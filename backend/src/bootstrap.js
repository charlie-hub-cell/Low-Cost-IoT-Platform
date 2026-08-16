const bcrypt = require('bcryptjs');
const pool = require('./db/pool');
const config = require('./config');

async function waitForDb(retries = 20, delayMs = 1500) {
  for (let i = 0; i < retries; i++) {
    try {
      await pool.query('SELECT 1');
      return;
    } catch (err) {
      console.log(`[bootstrap] waiting for database... (${i + 1}/${retries})`);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw new Error('Database not reachable after retries');
}

async function ensureDefaultAdmin() {
  const { rows } = await pool.query('SELECT id FROM users WHERE email = $1', [
    config.defaultAdmin.email,
  ]);
  if (rows.length > 0) return;

  const roleRes = await pool.query('SELECT id FROM roles WHERE name = $1', ['administrator']);
  if (roleRes.rows.length === 0) {
    console.warn('[bootstrap] administrator role missing, skipping admin creation');
    return;
  }
  const passwordHash = bcrypt.hashSync(config.defaultAdmin.password, 10);
  await pool.query(
    `INSERT INTO users (name, email, password_hash, role_id) VALUES ($1, $2, $3, $4)`,
    [config.defaultAdmin.name, config.defaultAdmin.email, passwordHash, roleRes.rows[0].id]
  );
  console.log(`[bootstrap] created default admin user: ${config.defaultAdmin.email}`);
}

async function runBootstrap() {
  await waitForDb();
  await ensureDefaultAdmin();
}

module.exports = { runBootstrap };
