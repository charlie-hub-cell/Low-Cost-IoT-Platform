import React, { useEffect, useState } from 'react';
import { listDevices, exportCsvUrl } from '../services/api';

const TYPES = [
  { key: 'turbidity', label: 'Turbidity Report' },
  { key: 'flow', label: 'Flow Rate Report' },
  { key: 'production', label: 'Water Production Report' },
  { key: 'battery', label: 'Battery Status Report' },
];

export default function Reports() {
  const [devices, setDevices] = useState([]);
  const [deviceId, setDeviceId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  useEffect(() => {
    listDevices().then(({ data }) => {
      setDevices(data.devices);
      if (data.devices.length) setDeviceId(data.devices[0].id);
    });
  }, []);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Reports</h1>

      <div className="card flex flex-wrap gap-4 items-end">
        <div>
          <label className="text-sm">Device</label>
          <select value={deviceId} onChange={(e) => setDeviceId(e.target.value)}
            className="block mt-1 rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent px-3 py-2 text-sm">
            {devices.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </div>
        <div>
          <label className="text-sm">From</label>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)}
            className="block mt-1 rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="text-sm">To</label>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)}
            className="block mt-1 rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent px-3 py-2 text-sm" />
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {TYPES.map((t) => (
          <div key={t.key} className="card flex items-center justify-between">
            <span className="font-medium">{t.label}</span>
            <a
              className="text-sm px-3 py-1.5 rounded-lg bg-brand-500 text-white"
              href={deviceId ? exportCsvUrl(deviceId, t.key, { from, to }) : '#'}
              target="_blank" rel="noreferrer"
            >
              Export CSV
            </a>
          </div>
        ))}
      </div>
      <p className="text-xs text-gray-400">
        Excel/PDF export: pipe the same CSV endpoint through a conversion step (e.g. SheetJS for
        .xlsx, a headless-Chromium/PDF service for .pdf) — the query and data shape are already
        report-ready.
      </p>
    </div>
  );
}
