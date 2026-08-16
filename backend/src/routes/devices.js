const express = require('express');
const { z } = require('zod');
const pool = require('../db/pool');
const { authenticate } = require('../middleware/auth');
const { requireRole } = require('../middleware/rbac');
const { sendCommand } = require('../mqtt/mqttClient');
const { logEvent } = require('../utils/audit');

const router = express.Router();
router.use(authenticate);

// ---- List devices ----
router.get('/', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT d.*,
       (SELECT liters_lifetime FROM water_production wp WHERE wp.device_id = d.id ORDER BY recorded_at DESC LIMIT 1) AS liters_lifetime,
       (SELECT liters_today FROM water_production wp WHERE wp.device_id = d.id ORDER BY recorded_at DESC LIMIT 1) AS liters_today
     FROM devices d ORDER BY d.created_at DESC`
  );
  res.json({ devices: rows });
});

// ---- Register new device ----
const createSchema = z.object({
  device_uid: z.string().min(1),
  name: z.string().min(1),
  location: z.string().optional(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  turbidity_threshold: z.number().positive().optional(),
  filter_capacity_l: z.number().positive().optional(),
});

router.post('/', requireRole('administrator'), async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0].message });
  const d = parsed.data;
  try {
    const { rows } = await pool.query(
      `INSERT INTO devices (device_uid, name, location, latitude, longitude, turbidity_threshold, filter_capacity_l)
       VALUES ($1,$2,$3,$4,$5,COALESCE($6,5.0),COALESCE($7,20000)) RETURNING *`,
      [d.device_uid, d.name, d.location, d.latitude, d.longitude, d.turbidity_threshold, d.filter_capacity_l]
    );
    res.status(201).json({ device: rows[0] });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'device_uid already registered' });
    throw err;
  }
});

// ---- Device details ----
router.get('/:id', async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM devices WHERE id = $1', [req.params.id]);
  if (rows.length === 0) return res.status(404).json({ error: 'Device not found' });
  res.json({ device: rows[0] });
});

async function loadDeviceOr404(req, res) {
  const { rows } = await pool.query('SELECT * FROM devices WHERE id = $1', [req.params.id]);
  if (rows.length === 0) {
    res.status(404).json({ error: 'Device not found' });
    return null;
  }
  return rows[0];
}

// ---- Remote control ----
router.post('/:id/pump', requireRole('operator'), async (req, res) => {
  const device = await loadDeviceOr404(req, res);
  if (!device) return;
  const on = !!req.body.on;
  const cmd = await sendCommand(device, on ? 'pump_on' : 'pump_off', {}, req.user.id);
  res.json({ command: cmd });
});

router.post('/:id/valve', requireRole('operator'), async (req, res) => {
  const device = await loadDeviceOr404(req, res);
  if (!device) return;
  const open = !!req.body.open;
  const cmd = await sendCommand(device, open ? 'valve_open' : 'valve_close', {}, req.user.id);
  res.json({ command: cmd });
});

router.post('/:id/mode', requireRole('operator'), async (req, res) => {
  const device = await loadDeviceOr404(req, res);
  if (!device) return;
  const mode = req.body.mode === 'manual' ? 'manual' : 'auto';
  await pool.query('UPDATE devices SET mode = $1 WHERE id = $2', [mode, device.id]);
  const cmd = await sendCommand(device, 'set_mode', { mode }, req.user.id);
  await logEvent({ deviceId: device.id, userId: req.user.id, eventType: 'mode_changed', description: `Mode -> ${mode}` });
  res.json({ command: cmd });
});

router.post('/:id/threshold', requireRole('operator'), async (req, res) => {
  const device = await loadDeviceOr404(req, res);
  if (!device) return;
  const threshold = Number(req.body.turbidity_threshold);
  if (!Number.isFinite(threshold) || threshold <= 0) {
    return res.status(400).json({ error: 'Invalid threshold' });
  }
  await pool.query('UPDATE devices SET turbidity_threshold = $1 WHERE id = $2', [threshold, device.id]);
  const cmd = await sendCommand(device, 'set_threshold', { turbidity_threshold: threshold }, req.user.id);
  res.json({ command: cmd });
});

router.post('/:id/restart', requireRole('operator'), async (req, res) => {
  const device = await loadDeviceOr404(req, res);
  if (!device) return;
  const cmd = await sendCommand(device, 'restart', {}, req.user.id);
  await logEvent({ deviceId: device.id, userId: req.user.id, eventType: 'system_restart', description: 'Restart requested' });
  res.json({ command: cmd });
});

router.post('/:id/ota', requireRole('administrator'), async (req, res) => {
  const device = await loadDeviceOr404(req, res);
  if (!device) return;
  const { firmware_version_id, file_url } = req.body;
  // EXTENSION: look up firmware_versions row, verify checksum, host binary (S3/MinIO),
  // and have the firmware pull it via HTTPS from the URL sent in the command payload.
  const cmd = await sendCommand(device, 'ota_update', { firmware_version_id, file_url }, req.user.id);
  await pool.query(
    `INSERT INTO ota_update_history (device_id, firmware_version_id, initiated_by) VALUES ($1,$2,$3)`,
    [device.id, firmware_version_id || null, req.user.id]
  );
  res.json({ command: cmd });
});

router.get('/:id/logs', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT * FROM event_logs WHERE device_id = $1 ORDER BY created_at DESC LIMIT 200`,
    [req.params.id]
  );
  res.json({ logs: rows });
});

router.get('/:id/maintenance', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT m.*, u.name AS performed_by_name FROM maintenance_records m
     LEFT JOIN users u ON u.id = m.performed_by
     WHERE device_id = $1 ORDER BY performed_at DESC`,
    [req.params.id]
  );
  res.json({ maintenance: rows });
});

router.post('/:id/maintenance', requireRole('operator'), async (req, res) => {
  const device = await loadDeviceOr404(req, res);
  if (!device) return;
  const { type, notes, liters_at_service } = req.body;
  const { rows } = await pool.query(
    `INSERT INTO maintenance_records (device_id, performed_by, type, notes, liters_at_service)
     VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [device.id, req.user.id, type, notes || null, liters_at_service || null]
  );
  res.status(201).json({ maintenance: rows[0] });
});

module.exports = router;
