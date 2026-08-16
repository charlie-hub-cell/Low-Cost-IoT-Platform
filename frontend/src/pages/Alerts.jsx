import React, { useCallback, useEffect, useState } from 'react';
import { listAlerts, resolveAlert } from '../services/api';
import { useAuth } from '../context/AuthContext.jsx';

const SEVERITY_COLOR = {
  info: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
  warning: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400',
  critical: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400',
};

export default function Alerts() {
  const { user } = useAuth();
  const [alerts, setAlerts] = useState([]);
  const [filter, setFilter] = useState('active');

  const load = useCallback(async () => {
    const params = filter === 'active' ? { resolved: false } : filter === 'resolved' ? { resolved: true } : {};
    const { data } = await listAlerts({ ...params, limit: 200 });
    setAlerts(data.alerts);
  }, [filter]);

  useEffect(() => {
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [load]);

  const canResolve = user?.role === 'administrator' || user?.role === 'operator';

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Alerts</h1>
        <select value={filter} onChange={(e) => setFilter(e.target.value)}
          className="rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent px-3 py-2 text-sm">
          <option value="active">Active</option>
          <option value="resolved">Resolved</option>
          <option value="all">All</option>
        </select>
      </div>

      <div className="card divide-y divide-gray-100 dark:divide-gray-800">
        {alerts.map((a) => (
          <div key={a.id} className="py-3 flex items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${SEVERITY_COLOR[a.severity]}`}>{a.severity}</span>
                <span className="text-sm font-medium">{a.device_name}</span>
              </div>
              <div className="text-sm">{a.message}</div>
              <div className="text-xs text-gray-400">{new Date(a.created_at).toLocaleString()}</div>
            </div>
            {canResolve && !a.is_resolved && (
              <button onClick={() => resolveAlert(a.id).then(load)} className="text-xs px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 shrink-0">
                Resolve
              </button>
            )}
            {a.is_resolved && <span className="text-xs text-gray-400 shrink-0">Resolved</span>}
          </div>
        ))}
        {alerts.length === 0 && <div className="text-sm text-gray-400 py-3">No alerts found.</div>}
      </div>
    </div>
  );
}
