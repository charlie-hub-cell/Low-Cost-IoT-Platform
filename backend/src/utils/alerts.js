const pool = require('../db/pool');

let broadcastFn = null;
/** Injected by websocket/ws.js so alerts can push live to connected dashboards. */
function setBroadcaster(fn) {
  broadcastFn = fn;
}

async function raiseAlert(deviceId, type, severity, message) {
  const { rows } = await pool.query(
    `INSERT INTO alerts (device_id, type, severity, message) VALUES ($1, $2, $3, $4) RETURNING *`,
    [deviceId, type, severity, message]
  );
  const alert = rows[0];

  if (broadcastFn) {
    broadcastFn({ channel: 'alert', data: alert });
  }

  // EXTENSION: wire real providers here, e.g.:
  //   if (severity === 'critical') await sendSms(...); await sendEmail(...);
  // Keep this fire-and-forget so alert creation is never blocked by a provider outage.
  dispatchNotifications(alert).catch((err) =>
    console.error('[alerts] notification dispatch failed', err.message)
  );

  return alert;
}

async function dispatchNotifications(alert) {
  // EXTENSION: Email (e.g. via nodemailer/SendGrid), SMS (Twilio/Africa's Talking),
  // WhatsApp Business API, and Web Push (VAPID) all plug in here based on user
  // notification preferences (a `notification_preferences` table is a natural add-on).
  console.log(`[notify] (${alert.severity}) ${alert.type}: ${alert.message}`);
}

async function resolveAlertsOfType(deviceId, type) {
  await pool.query(
    `UPDATE alerts SET is_resolved = TRUE, resolved_at = now()
     WHERE device_id = $1 AND type = $2 AND is_resolved = FALSE`,
    [deviceId, type]
  );
}

module.exports = { raiseAlert, resolveAlertsOfType, setBroadcaster };
