const express = require('express');
const pool = require('../db/pool');
const { authenticate } = require('../middleware/auth');
const { requireRole } = require('../middleware/rbac');

const router = express.Router();
router.use(authenticate);

router.get('/', async (req, res) => {
  const { device_id, resolved, limit = 100 } = req.query;
  const clauses = [];
  const params = [];
  if (device_id) {
    params.push(device_id);
    clauses.push(`device_id = $${params.length}`);
  }
  if (resolved !== undefined) {
    params.push(resolved === 'true');
    clauses.push(`is_resolved = $${params.length}`);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  params.push(Number(limit));
  const { rows } = await pool.query(
    `SELECT a.*, d.name AS device_name FROM alerts a
     JOIN devices d ON d.id = a.device_id
     ${where} ORDER BY a.created_at DESC LIMIT $${params.length}`,
    params
  );
  res.json({ alerts: rows });
});

router.post('/:id/resolve', requireRole('operator'), async (req, res) => {
  const { rows } = await pool.query(
    `UPDATE alerts SET is_resolved = TRUE, resolved_at = now() WHERE id = $1 RETURNING *`,
    [req.params.id]
  );
  if (rows.length === 0) return res.status(404).json({ error: 'Alert not found' });
  res.json({ alert: rows[0] });
});

module.exports = router;
