const express = require('express');
const pool = require('../db/pool');
const { authenticate } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

// Bucket sizes map to Postgres date_trunc precision
const GRANULARITY = { hourly: 'hour', daily: 'day', weekly: 'week', monthly: 'month' };

function parseRange(req) {
  const { from, to, granularity = 'daily' } = req.query;
  const toDate = to ? new Date(to) : new Date();
  const fromDate = from ? new Date(from) : new Date(toDate.getTime() - 7 * 24 * 60 * 60 * 1000);
  const bucket = GRANULARITY[granularity] || 'day';
  return { fromDate, toDate, bucket };
}

// GET /api/sensors/:deviceId/turbidity?from&to&granularity
router.get('/:deviceId/turbidity', async (req, res) => {
  const { fromDate, toDate, bucket } = parseRange(req);
  const { rows } = await pool.query(
    `SELECT date_trunc($1, recorded_at) AS bucket, AVG(turbidity_ntu) AS avg_turbidity, MAX(turbidity_ntu) AS max_turbidity
     FROM sensor_readings
     WHERE device_id = $2 AND recorded_at BETWEEN $3 AND $4
     GROUP BY bucket ORDER BY bucket`,
    [bucket, req.params.deviceId, fromDate, toDate]
  );
  res.json({ series: rows });
});

router.get('/:deviceId/flow', async (req, res) => {
  const { fromDate, toDate, bucket } = parseRange(req);
  const { rows } = await pool.query(
    `SELECT date_trunc($1, recorded_at) AS bucket, AVG(flow_rate_lpm) AS avg_flow, MAX(flow_rate_lpm) AS max_flow
     FROM flow_data
     WHERE device_id = $2 AND recorded_at BETWEEN $3 AND $4
     GROUP BY bucket ORDER BY bucket`,
    [bucket, req.params.deviceId, fromDate, toDate]
  );
  res.json({ series: rows });
});

router.get('/:deviceId/production', async (req, res) => {
  const { fromDate, toDate, bucket } = parseRange(req);
  const { rows } = await pool.query(
    `SELECT date_trunc($1, recorded_at) AS bucket, MAX(liters_today) AS liters_today, MAX(liters_lifetime) AS liters_lifetime
     FROM water_production
     WHERE device_id = $2 AND recorded_at BETWEEN $3 AND $4
     GROUP BY bucket ORDER BY bucket`,
    [bucket, req.params.deviceId, fromDate, toDate]
  );
  res.json({ series: rows });
});

router.get('/:deviceId/battery', async (req, res) => {
  const { fromDate, toDate, bucket } = parseRange(req);
  const { rows } = await pool.query(
    `SELECT date_trunc($1, recorded_at) AS bucket, AVG(voltage) AS avg_voltage, AVG(percentage) AS avg_percentage
     FROM battery_status
     WHERE device_id = $2 AND recorded_at BETWEEN $3 AND $4
     GROUP BY bucket ORDER BY bucket`,
    [bucket, req.params.deviceId, fromDate, toDate]
  );
  res.json({ series: rows });
});

// GET /api/sensors/:deviceId/export.csv?type=turbidity&from&to
router.get('/:deviceId/export.csv', async (req, res) => {
  const { fromDate, toDate } = parseRange(req);
  const type = req.query.type || 'turbidity';
  const tableMap = {
    turbidity: { table: 'sensor_readings', cols: 'recorded_at, turbidity_ntu, battery_pct, battery_v, wifi_rssi' },
    flow: { table: 'flow_data', cols: 'recorded_at, flow_rate_lpm' },
    production: { table: 'water_production', cols: 'recorded_at, liters_today, liters_month, liters_lifetime' },
    battery: { table: 'battery_status', cols: 'recorded_at, voltage, percentage, charging' },
  };
  const cfg = tableMap[type];
  if (!cfg) return res.status(400).json({ error: 'Unknown export type' });

  const { rows } = await pool.query(
    `SELECT ${cfg.cols} FROM ${cfg.table} WHERE device_id = $1 AND recorded_at BETWEEN $2 AND $3 ORDER BY recorded_at`,
    [req.params.deviceId, fromDate, toDate]
  );

  const header = cfg.cols.split(',').map((c) => c.trim());
  const csvLines = [header.join(',')];
  for (const row of rows) {
    csvLines.push(header.map((h) => JSON.stringify(row[h] ?? '')).join(','));
  }

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="${type}-${req.params.deviceId}.csv"`);
  res.send(csvLines.join('\n'));
});

module.exports = router;
