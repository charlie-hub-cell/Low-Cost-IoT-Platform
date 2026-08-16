const mqtt = require('mqtt');
const config = require('../config');
const pool = require('../db/pool');
const { logEvent } = require('../utils/audit');
const { raiseAlert, resolveAlertsOfType } = require('../utils/alerts');

/*
 * TOPIC CONTRACT
 * --------------
 * devices/<device_uid>/telemetry   <- device publishes sensor + production data
 * devices/<device_uid>/status      <- device publishes heartbeat / connectivity state
 * devices/<device_uid>/commands    -> backend publishes control commands
 * devices/<device_uid>/commands/ack <- device confirms a command was executed
 *
 * Payloads are JSON. See firmware/xiao_esp32c3_water_purifier for the producer side.
 *
 * EXTENSION (LoRaWAN): add a second ingestion path (e.g. a LoRaWAN network-server
 * webhook -> POST /internal/ingest) that normalizes payloads into the same
 * `ingestTelemetry`/`ingestStatus` functions below, so the rest of the pipeline
 * (DB writes, alerts, WebSocket broadcast) is untouched.
 */

let client = null;
let broadcast = () => {};

function connectMqtt(broadcastFn) {
  broadcast = broadcastFn || broadcast;

  client = mqtt.connect(config.mqttUrl, {
    username: config.mqttUsername || undefined,
    password: config.mqttPassword || undefined,
    reconnectPeriod: 3000,
    clientId: `wp-backend-${Math.random().toString(16).slice(2)}`,
  });

  client.on('connect', () => {
    console.log('[mqtt] connected to broker');
    client.subscribe('devices/+/telemetry');
    client.subscribe('devices/+/status');
    client.subscribe('devices/+/commands/ack');
  });

  client.on('reconnect', () => console.log('[mqtt] reconnecting...'));
  client.on('error', (err) => console.error('[mqtt] error', err.message));

  client.on('message', async (topic, payloadBuf) => {
    const parts = topic.split('/'); // devices, <uid>, <leaf>, [ack]
    const deviceUid = parts[1];
    const leaf = parts[2];

    let payload;
    try {
      payload = JSON.parse(payloadBuf.toString());
    } catch {
      console.warn(`[mqtt] invalid JSON on ${topic}`);
      return;
    }

    try {
      if (leaf === 'telemetry') await handleTelemetry(deviceUid, payload);
      else if (leaf === 'status') await handleStatus(deviceUid, payload);
      else if (leaf === 'commands' && parts[3] === 'ack') await handleCommandAck(deviceUid, payload);
    } catch (err) {
      console.error(`[mqtt] failed handling ${topic}`, err);
    }
  });

  startOfflineWatchdog();
  return client;
}

async function getDeviceByUid(deviceUid) {
  const { rows } = await pool.query('SELECT * FROM devices WHERE device_uid = $1', [deviceUid]);
  return rows[0] || null;
}

async function markOnline(device) {
  await pool.query(
    `UPDATE devices SET status = 'online', last_seen_at = now(), firmware_version = COALESCE($2, firmware_version) WHERE id = $1`,
    [device.id, device.firmware_version || null]
  );
  if (device.status !== 'online') {
    await raiseAlert(device.id, 'device_online', 'info', `${device.name} came back online`);
    await resolveAlertsOfType(device.id, 'device_offline');
  }
}

async function handleTelemetry(deviceUid, payload) {
  const device = await getDeviceByUid(deviceUid);
  if (!device) {
    console.warn(`[mqtt] telemetry from unknown device ${deviceUid}`);
    return;
  }
  await markOnline({ ...device, firmware_version: payload.firmware_version });

  const {
    turbidity_ntu, flow_rate_lpm, liters_today, liters_month, liters_lifetime,
    battery_pct, battery_v, external_power, wifi_rssi,
    pump_on, valve_open,
  } = payload;

  await pool.query(
    `INSERT INTO sensor_readings (device_id, turbidity_ntu, battery_pct, battery_v, external_power, wifi_rssi)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [device.id, turbidity_ntu, battery_pct, battery_v, !!external_power, wifi_rssi]
  );

  if (flow_rate_lpm !== undefined) {
    await pool.query(
      `INSERT INTO flow_data (device_id, flow_rate_lpm) VALUES ($1,$2)`,
      [device.id, flow_rate_lpm]
    );
  }

  if (liters_today !== undefined) {
    await pool.query(
      `INSERT INTO water_production (device_id, liters_today, liters_month, liters_lifetime)
       VALUES ($1,$2,$3,$4)`,
      [device.id, liters_today, liters_month || 0, liters_lifetime || 0]
    );
  }

  if (battery_v !== undefined) {
    await pool.query(
      `INSERT INTO battery_status (device_id, voltage, percentage, charging) VALUES ($1,$2,$3,$4)`,
      [device.id, battery_v, battery_pct, !!external_power]
    );
  }

  // ---- Business rule alerts ----
  if (turbidity_ntu !== undefined && turbidity_ntu > device.turbidity_threshold) {
    await raiseAlert(device.id, 'high_turbidity', 'warning',
      `Turbidity ${turbidity_ntu} NTU exceeds threshold ${device.turbidity_threshold} NTU on ${device.name}`);
  }
  if (battery_pct !== undefined && battery_pct <= 20 && battery_pct > 10) {
    await raiseAlert(device.id, 'low_battery', 'warning', `${device.name} battery at ${battery_pct}%`);
  }
  if (battery_pct !== undefined && battery_pct <= 10) {
    await raiseAlert(device.id, 'critical_battery', 'critical', `${device.name} battery critical at ${battery_pct}%`);
  }
  if (pump_on && (flow_rate_lpm === undefined || flow_rate_lpm <= 0)) {
    await raiseAlert(device.id, 'no_water_flow', 'critical', `Pump running but no flow detected on ${device.name}`);
  }
  if (liters_lifetime !== undefined && device.filter_capacity_l) {
    const usedPct = (liters_lifetime / device.filter_capacity_l) * 100;
    if (usedPct >= 90) {
      await raiseAlert(device.id, 'filter_replacement_due', 'warning',
        `Filter on ${device.name} at ${usedPct.toFixed(0)}% of rated life`);
    }
  }

  broadcast({
    channel: 'telemetry',
    data: { device_id: device.id, device_uid: deviceUid, pump_on, valve_open, ...payload },
  });
}

async function handleStatus(deviceUid, payload) {
  const device = await getDeviceByUid(deviceUid);
  if (!device) return;
  await markOnline({ ...device, firmware_version: payload.firmware_version });
  broadcast({ channel: 'status', data: { device_id: device.id, device_uid: deviceUid, ...payload } });
}

async function handleCommandAck(deviceUid, payload) {
  const device = await getDeviceByUid(deviceUid);
  if (!device || !payload.command_id) return;
  await pool.query(
    `UPDATE commands SET status = $1, acked_at = now() WHERE id = $2`,
    [payload.success ? 'acked' : 'failed', payload.command_id]
  );
  broadcast({ channel: 'command_ack', data: { device_id: device.id, ...payload } });
}

/** Publishes a command to a device and records it for audit/history. */
async function sendCommand(device, command, payload = {}, userId = null) {
  const { rows } = await pool.query(
    `INSERT INTO commands (device_id, issued_by, command, payload) VALUES ($1,$2,$3,$4) RETURNING *`,
    [device.id, userId, command, JSON.stringify(payload)]
  );
  const record = rows[0];

  if (!client || !client.connected) {
    await pool.query(`UPDATE commands SET status = 'failed' WHERE id = $1`, [record.id]);
    throw new Error('MQTT broker not connected');
  }

  client.publish(
    `devices/${device.device_uid}/commands`,
    JSON.stringify({ command_id: record.id, command, ...payload })
  );

  await logEvent({
    deviceId: device.id,
    userId,
    eventType: 'command_issued',
    description: `Issued ${command} to ${device.name}`,
    metadata: payload,
  });

  return record;
}

/** Periodically marks devices offline if no heartbeat within the configured timeout. */
function startOfflineWatchdog() {
  setInterval(async () => {
    try {
      const { rows } = await pool.query(
        `SELECT * FROM devices
         WHERE status = 'online'
           AND (last_seen_at IS NULL OR last_seen_at < now() - ($1 || ' seconds')::interval)`,
        [config.deviceOfflineTimeoutSeconds]
      );
      for (const device of rows) {
        await pool.query(`UPDATE devices SET status = 'offline' WHERE id = $1`, [device.id]);
        await raiseAlert(device.id, 'device_offline', 'critical', `${device.name} stopped sending heartbeats`);
        broadcast({ channel: 'status', data: { device_id: device.id, status: 'offline' } });
      }
    } catch (err) {
      console.error('[watchdog] error checking device liveness', err.message);
    }
  }, 30_000);
}

module.exports = { connectMqtt, sendCommand };
