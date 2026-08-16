import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listDevices, listAlerts } from '../services/api';
import { useLiveSocket } from '../services/useLiveSocket.js';
import SensorCard from '../components/SensorCard.jsx';

export default function Dashboard() {
  const [devices, setDevices] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [live, setLive] = useState({}); // device_id -> latest telemetry

  const refresh = useCallback(async () => {
    const [d, a] = await Promise.all([listDevices(), listAlerts({ resolved: false, limit: 10 })]);
    setDevices(d.data.devices);
    setAlerts(a.data.alerts);
  }, []);

  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, 30000);
    return () => clearInterval(interval);
  }, [refresh]);

  const onMessage = useCallback((msg) => {
    if (msg.channel === 'telemetry' || msg.channel === 'status') {
      setLive((prev) => ({ ...prev, [msg.data.device_id]: { ...prev[msg.data.device_id], ...msg.data } }));
    }
    if (msg.channel === 'alert') {
      setAlerts((prev) => [msg.data, ...prev].slice(0, 10));
    }
  }, []);

  const { connected } = useLiveSocket(onMessage);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Overview</h1>
        <span className={`text-xs px-2 py-1 rounded-full ${connected ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400' : 'bg-gray-100 text-gray-500 dark:bg-gray-800'}`}>
          {connected ? 'Live' : 'Connecting...'}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <SensorCard label="Total Devices" value={devices.length} />
        <SensorCard
          label="Online"
          value={devices.filter((d) => (live[d.id]?.status || d.status) === 'online').length}
          badge="Online"
          badgeColor="green"
        />
        <SensorCard
          label="Offline"
          value={devices.filter((d) => (live[d.id]?.status || d.status) === 'offline').length}
          badge="Offline"
          badgeColor="red"
        />
        <SensorCard label="Active Alerts" value={alerts.length} badge={alerts.length ? 'Needs attention' : 'All clear'} badgeColor={alerts.length ? 'amber' : 'green'} />
      </div>

      <div>
        <h2 className="text-lg font-medium mb-3">Devices</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {devices.map((d) => {
            const l = live[d.id] || {};
            const status = l.status || d.status;
            return (
              <Link to={`/devices/${d.id}`} key={d.id} className="card hover:shadow-md transition block">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-semibold">{d.name}</span>
                  <span className={`text-xs px-2 py-0.5 rounded-full ${status === 'online' ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400' : 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400'}`}>
                    {status}
                  </span>
                </div>
                <div className="text-sm text-gray-500 mb-3">{d.location}</div>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>Turbidity: <span className="font-medium">{l.turbidity_ntu ?? '—'} NTU</span></div>
                  <div>Flow: <span className="font-medium">{l.flow_rate_lpm ?? '—'} L/min</span></div>
                  <div>Battery: <span className="font-medium">{l.battery_pct ?? '—'}%</span></div>
                  <div>Mode: <span className="font-medium capitalize">{d.mode}</span></div>
                </div>
              </Link>
            );
          })}
          {devices.length === 0 && <div className="text-gray-400 text-sm">No devices registered yet.</div>}
        </div>
      </div>

      <div>
        <h2 className="text-lg font-medium mb-3">Recent Alerts</h2>
        <div className="card divide-y divide-gray-100 dark:divide-gray-800">
          {alerts.length === 0 && <div className="text-sm text-gray-400 py-2">No active alerts.</div>}
          {alerts.map((a) => (
            <div key={a.id} className="py-2 flex justify-between text-sm">
              <span>{a.message}</span>
              <span className="text-gray-400">{new Date(a.created_at).toLocaleString()}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
