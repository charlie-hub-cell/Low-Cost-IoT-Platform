const express = require('express');
const { z } = require('zod');
const pool = require('../db/pool');
const { authenticate } = require('../middleware/auth');
const { requireRole } = require('../middleware/rbac');
const { logEvent } = require('../utils/audit');

const router = express.Router();
router.use(authenticate);

router.get('/', requireRole('operator'), async (req, res) => {
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email, r.name AS role, u.is_active, u.created_at
     FROM users u JOIN roles r ON r.id = u.role_id ORDER BY u.created_at DESC`
  );
  res.json({ users: rows });
});

const updateSchema = z.object({
  name: z.string().min(1).optional(),
  role: z.enum(['administrator', 'operator', 'viewer']).optional(),
  is_active: z.boolean().optional(),
});

router.patch('/:id', requireRole('administrator'), async (req, res) => {
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0].message });
  const { name, role, is_active } = parsed.data;

  let roleId = null;
  if (role) {
    const r = await pool.query('SELECT id FROM roles WHERE name = $1', [role]);
    if (r.rows.length === 0) return res.status(400).json({ error: 'Unknown role' });
    roleId = r.rows[0].id;
  }

  const { rows } = await pool.query(
    `UPDATE users SET
       name = COALESCE($1, name),
       role_id = COALESCE($2, role_id),
       is_active = COALESCE($3, is_active)
     WHERE id = $4
     RETURNING id, name, email, is_active`,
    [name || null, roleId, is_active === undefined ? null : is_active, req.params.id]
  );
  if (rows.length === 0) return res.status(404).json({ error: 'User not found' });

  await logEvent({ userId: req.user.id, eventType: 'user_updated', description: `Updated user ${req.params.id}` });
  res.json({ user: rows[0] });
});

router.delete('/:id', requireRole('administrator'), async (req, res) => {
  await pool.query('DELETE FROM users WHERE id = $1', [req.params.id]);
  await logEvent({ userId: req.user.id, eventType: 'user_deleted', description: `Deleted user ${req.params.id}` });
  res.status(204).send();
});

module.exports = router;
