const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const rateLimit = require('express-rate-limit');
const pool = require('../db/pool');
const config = require('../config');
const { authenticate } = require('../middleware/auth');
const { requireRole } = require('../middleware/rbac');
const { logEvent } = require('../utils/audit');

const router = express.Router();

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20 });

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

router.post('/login', loginLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid credentials payload' });
  const { email, password } = parsed.data;

  const { rows } = await pool.query(
    `SELECT u.*, r.name AS role_name FROM users u
     JOIN roles r ON r.id = u.role_id
     WHERE u.email = $1 AND u.is_active = TRUE`,
    [email]
  );
  const user = rows[0];
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  const token = jwt.sign(
    { id: user.id, email: user.email, role: user.role_name, name: user.name },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );

  await logEvent({ userId: user.id, eventType: 'login', description: `${user.email} logged in` });

  res.json({
    token,
    user: { id: user.id, name: user.name, email: user.email, role: user.role_name },
  });
});

router.get('/me', authenticate, (req, res) => {
  res.json({ user: req.user });
});

// Admin-only user creation (also available via /users routes)
const registerSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(8),
  role: z.enum(['administrator', 'operator', 'viewer']).default('viewer'),
});

router.post('/register', authenticate, requireRole('administrator'), async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0].message });
  const { name, email, password, role } = parsed.data;

  const roleRes = await pool.query('SELECT id FROM roles WHERE name = $1', [role]);
  if (roleRes.rows.length === 0) return res.status(400).json({ error: 'Unknown role' });

  const passwordHash = bcrypt.hashSync(password, 10);
  try {
    const { rows } = await pool.query(
      `INSERT INTO users (name, email, password_hash, role_id) VALUES ($1,$2,$3,$4)
       RETURNING id, name, email`,
      [name, email, passwordHash, roleRes.rows[0].id]
    );
    await logEvent({ userId: req.user.id, eventType: 'user_created', description: `Created user ${email}` });
    res.status(201).json({ user: rows[0] });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Email already in use' });
    throw err;
  }
});

module.exports = router;
