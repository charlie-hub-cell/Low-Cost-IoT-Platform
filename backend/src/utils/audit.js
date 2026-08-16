const pool = require('../db/pool');

/**
 * Writes an entry to event_logs. Used for both system events (device_id set,
 * user_id null) and user actions (user_id set) -> acts as the audit trail.
 */
async function logEvent({ deviceId = null, userId = null, eventType, description = '', metadata = {} }) {
  try {
    await pool.query(
      `INSERT INTO event_logs (device_id, user_id, event_type, description, metadata)
       VALUES ($1, $2, $3, $4, $5)`,
      [deviceId, userId, eventType, description, JSON.stringify(metadata)]
    );
  } catch (err) {
    console.error('[audit] failed to write event log', err.message);
  }
}

module.exports = { logEvent };
