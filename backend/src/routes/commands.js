const express = require('express');
const pool = require('../db/pool');
const { authenticate } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

router.get('/', async (req, res) => {
  const { device_id, limit = 100 } = req.query;
  const params = [];
  let where = '';
  if (device_id) {
    params.push(device_id);
    where = 'WHERE c.device_id = $1';
  }
  params.push(Number(limit));
  const { rows } = await pool.query(
    `SELECT c.*, u.name AS issued_by_name FROM commands c
     LEFT JOIN users u ON u.id = c.issued_by
     ${where} ORDER BY c.created_at DESC LIMIT $${params.length}`,
    params
  );
  res.json({ commands: rows });
});

module.exports = router;
