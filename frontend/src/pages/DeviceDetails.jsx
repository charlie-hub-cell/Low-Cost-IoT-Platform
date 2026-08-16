import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  getDevice, setPump, setValve, setMode, setThreshold, restartDevice,
  getDeviceLogs, getMaintenance, addMaintenance,
} from '../services/api';
import { useLiveSocket } from '../services/useLiveSocket.js';
import { useAuth } from '../context/AuthContext.jsx';
import SensorCard from '../components/SensorCard.jsx';

export default function DeviceDetails() {
  const { id } = useParams();
  const { user } = useAuth();
  const [device, setDevice] = useState(null);
  const [live, setLive] = useState({});
  const [logs, setLogs] = useState([]);
  const [maintenance, setMaintenance] = useState([]);
  const [thresholdInput, setThresholdInput] = useState('');
  const [maintNote, setMaintNote] = useState('');
  const [actionError, setActionError] = useState('');
  const canControl = user?.role === 'administrator' || user?.role === 'operator';

  const load = useCallback(async () => {
    const [d, l, m] = await Promise.all([getDevice(id), getDeviceLogs(id), getMaintenance(id)]);
    setDevice(d.data.device);
    setThresholdInput(d.data.device.turbidity_threshold);
    setLogs(l.data.logs);
    setMaintenance(m.data.maintenance);
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const onMessage = useCallback((msg) => {
    if ((msg.channel === 'telemetry' || msg.channel === 'status') && msg.data.device_id === id) {
      setLive((prev) => ({ ...prev, ...msg.data }));
    }
  }, [id]);
  useLiveSocket(onMessage);

  if (!device) return <div className="text-gray-400">Loading device...</div>;

  const status = live.status || device.status;

 async function action(fn) {
    try {
      setActionError('');
      await fn();
      load();
    } catch (err) {
      setActionError(err.response?.data?.error || err.message || 'Command failed');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{device.name}</h1>
          <p className="text-sm text-gray-400">{device.location} · UID: {device.device_uid}</p>
        </div>
        <span className={`px-3 py-1 rounded-full text-sm ${status === 'online' ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400' : 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400'}`}>
          {status}
        </span>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <SensorCard label="Turbidity" value={live.turbidity_ntu ?? '—'} unit="NTU" />
        <SensorCard label="Flow Rate" value={live.flow_rate_lpm ?? '—'} unit="L/min" />
        <SensorCard label="Liters Today" value={live.liters_today ?? '—'} unit="L" />
        <SensorCard label="Lifetime Liters" value={device.liters_lifetime ?? live.liters_lifetime ?? '—'} unit="L" />
        <SensorCard label="Pump" value={live.pump_on ? 'ON' : 'OFF'} badge={live.pump_on ? 'Running' : 'Idle'} badgeColor={live.pump_on ? 'green' : 'gray'} />
        <SensorCard label="Valve" value={live.valve_open ? 'OPEN' : 'CLOSED'} />
        <SensorCard label="Battery" value={live.battery_pct ?? '—'} unit="%" />
        <SensorCard label="Battery Voltage" value={live.battery_v ?? '—'} unit="V" />
        <SensorCard label="External Power" value={live.external_power ? 'Yes' : 'No'} />
        <SensorCard label="Wi-Fi RSSI" value={live.wifi_rssi ?? '—'} unit="dBm" />
        <SensorCard label="Firmware" value={device.firmware_version ?? '—'} />
        <SensorCard label="Mode" value={device.mode} />
      </div>

      {canControl && (
        <div className="card space-y-4">
          <h2 className="font-medium">Remote Control</h2>
          {actionError && <div className="text-red-600 text-sm">{actionError}</div>}
          <div className="flex flex-wrap gap-2">
            <button onClick={() => action(() => setPump(id, true))} className="px-3 py-2 rounded-lg bg-brand-500 text-white text-sm">Pump ON</button>
            <button onClick={() => action(() => setPump(id, false))} className="px-3 py-2 rounded-lg bg-gray-700 text-white text-sm">Pump OFF</button>
            <button onClick={() => action(() => setValve(id, true))} className="px-3 py-2 rounded-lg bg-brand-500 text-white text-sm">Open Valve</button>
            <button onClick={() => action(() => setValve(id, false))} className="px-3 py-2 rounded-lg bg-gray-700 text-white text-sm">Close Valve</button>
            <button onClick={() => action(() => setMode(id, device.mode === 'auto' ? 'manual' : 'auto'))} className="px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 text-sm">
              Switch to {device.mode === 'auto' ? 'Manual' : 'Auto'}
            </button>
            <button onClick={() => action(() => restartDevice(id))} className="px-3 py-2 rounded-lg border border-red-300 text-red-600 text-sm">Restart Device</button>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-sm">Turbidity threshold (NTU)</label>
            <input type="number" step="0.1" className="rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent px-2 py-1 w-24"
              value={thresholdInput} onChange={(e) => setThresholdInput(e.target.value)} />
            <button onClick={() => action(() => setThreshold(id, Number(thresholdInput)))} className="px-3 py-1.5 rounded-lg bg-brand-500 text-white text-sm">Update</button>
          </div>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        <div className="card">
          <h2 className="font-medium mb-2">Device Logs</h2>
          <div className="max-h-64 overflow-y-auto text-sm divide-y divide-gray-100 dark:divide-gray-800">
            {logs.map((l) => (
              <div key={l.id} className="py-1.5">
                <span className="text-gray-400">{new Date(l.created_at).toLocaleString()}</span> — {l.description || l.event_type}
              </div>
            ))}
            {logs.length === 0 && <div className="text-gray-400">No logs yet.</div>}
          </div>
        </div>

        <div className="card">
          <h2 className="font-medium mb-2">Maintenance History</h2>
          {canControl && (
            <div className="flex gap-2 mb-3">
              <input className="flex-1 rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent px-2 py-1 text-sm"
                placeholder="Note (e.g. filter replaced)" value={maintNote} onChange={(e) => setMaintNote(e.target.value)} />
              <button
                onClick={() => action(async () => {
                  await addMaintenance(id, { type: 'filter_replacement', notes: maintNote });
                  setMaintNote('');
                })}
                className="px-3 py-1.5 rounded-lg bg-brand-500 text-white text-sm"
              >
                Log
              </button>
            </div>
          )}
          <div className="max-h-52 overflow-y-auto text-sm divide-y divide-gray-100 dark:divide-gray-800">
            {maintenance.map((m) => (
              <div key={m.id} className="py-1.5">
                <span className="text-gray-400">{new Date(m.performed_at).toLocaleString()}</span> — {m.type}: {m.notes}
              </div>
            ))}
            {maintenance.length === 0 && <div className="text-gray-400">No maintenance recorded.</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
