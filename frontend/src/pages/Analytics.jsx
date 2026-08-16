import React, { useEffect, useState } from 'react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import { listDevices, getSeries, exportCsvUrl } from '../services/api';

const METRICS = [
  { key: 'turbidity', label: 'Turbidity', unit: 'NTU', dataKey: 'avg_turbidity', name: 'Avg NTU', color: '#2dd4bf' },
  { key: 'flow', label: 'Flow Rate', unit: 'L/min', dataKey: 'avg_flow', name: 'Avg L/min', color: '#38bdf8' },
  { key: 'production', label: 'Water Production', unit: 'L', dataKey: 'liters_today', name: 'Liters Today', color: '#fbbf24' },
  { key: 'battery', label: 'Battery Voltage', unit: 'V', dataKey: 'avg_voltage', name: 'Avg Volts', color: '#fb7185' },
];

function CustomTooltip({ active, payload, label, unit, color }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="rounded-lg border border-white/10 bg-[#0b1120]/95 px-3 py-2 shadow-[0_0_20px_rgba(0,0,0,0.5)] backdrop-blur-sm">
      <div className="text-[10px] uppercase tracking-wider text-slate-400">{label}</div>
      <div className="mt-0.5 font-mono text-sm font-semibold" style={{ color }}>
        {payload[0].value?.toLocaleString?.() ?? payload[0].value} <span className="text-slate-500 text-xs">{unit}</span>
      </div>
    </div>
  );
}

export default function Analytics() {
  const [devices, setDevices] = useState([]);
  const [deviceId, setDeviceId] = useState('');
  const [granularity, setGranularity] = useState('daily');
  const [series, setSeries] = useState({});
  const [error, setError] = useState('');

  useEffect(() => {
    listDevices().then(({ data }) => {
      setDevices(data.devices);

      if (data.devices.length) {
        setDeviceId(data.devices[0].id);
      }
    }).catch((err) => {
      setError(
        err.response?.data?.error ||
        err.message ||
        'Failed to load devices'
      );
    });
  }, []);

  useEffect(() => {
    if (!deviceId) {
      setSeries({});
      return;
    }

    setSeries({});
    setError('');

    METRICS.forEach(async (m) => {
      try {
        const { data } = await getSeries(
          deviceId,
          m.key,
          { granularity }
        );

        setSeries((prev) => ({
          ...prev,
          [m.key]: data.series.map((row) => ({
            ...row,
            bucket: new Date(row.bucket).toLocaleString(),
          })),
        }));
      } catch (err) {
        setError(
          err.response?.data?.error ||
          err.message ||
          `Failed to load ${m.label}`
        );
      }
    });
  }, [deviceId, granularity]);

  return (
    <div className="space-y-6 rounded-2xl bg-[#060a13] p-6 [background-image:radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.04)_1px,transparent_0)] [background-size:24px_24px]">
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold text-slate-100 tracking-tight">Analytics</h1>
          <span className="flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-emerald-400">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
            </span>
            Live
          </span>
        </div>
        {error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs text-red-400">
            {error}
          </div>
        )}
        <div className="flex gap-2">
          <select
            value={deviceId}
            onChange={(e) => setDeviceId(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-slate-200 font-mono focus:border-cyan-500/50 focus:outline-none"
          >
            <option value="">Select device</option>
            {devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.device_uid})
              </option>
            ))}
          </select>
          <select
            value={granularity}
            onChange={(e) => setGranularity(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-slate-200 font-mono focus:border-cyan-500/50 focus:outline-none"
          >
            <option value="hourly">Hourly</option>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {METRICS.map((m) => {
          const rows = series[m.key] || [];
          const latest = rows.length ? rows[rows.length - 1][m.dataKey] : null;
          const gradId = `grad-${m.key}`;

          return (
            <div
              key={m.key}
              className="relative rounded-xl border border-slate-800 bg-gradient-to-b from-slate-900/60 to-slate-950/60 p-4 backdrop-blur-sm overflow-hidden"
            >
              {/* corner ticks */}
              <span className="pointer-events-none absolute left-2 top-2 h-2 w-2 border-l border-t border-slate-700" />
              <span className="pointer-events-none absolute right-2 top-2 h-2 w-2 border-r border-t border-slate-700" />
              <span className="pointer-events-none absolute left-2 bottom-2 h-2 w-2 border-l border-b border-slate-700" />
              <span className="pointer-events-none absolute right-2 bottom-2 h-2 w-2 border-r border-b border-slate-700" />

              <div className="flex items-start justify-between mb-1">
                <div>
                  <h2 className="text-[11px] font-mono uppercase tracking-wider text-slate-400">{m.label}</h2>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="font-mono text-2xl font-semibold tabular-nums" style={{ color: m.color, textShadow: `0 0 12px ${m.color}66` }}>
                      {latest !== null && latest !== undefined ? Number(latest).toLocaleString() : '—'}
                    </span>
                    <span className="text-xs font-mono text-slate-500">{m.unit}</span>
                  </div>
                </div>
               {deviceId && (
  <a
    className="text-[10px] font-mono uppercase tracking-wider text-slate-500 hover:text-cyan-400 transition-colors"
    href={exportCsvUrl(deviceId, m.key, { granularity })}
    target="_blank"
    rel="noreferrer"
  >
    Export ↓
  </a>
)}
              </div>

              <ResponsiveContainer width="100%" height={200}>
                <AreaChart data={rows} margin={{ top: 8, right: 4, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={m.color} stopOpacity={0.45} />
                      <stop offset="100%" stopColor={m.color} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#1e293b" strokeDasharray="2 6" vertical={false} />
                  <XAxis
                    dataKey="bucket"
                    tick={{ fontSize: 9, fill: '#475569', fontFamily: 'monospace' }}
                    axisLine={{ stroke: '#1e293b' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 9, fill: '#475569', fontFamily: 'monospace' }}
                    axisLine={false}
                    tickLine={false}
                    width={40}
                  />
                  <Tooltip content={<CustomTooltip unit={m.unit} color={m.color} />} cursor={{ stroke: m.color, strokeWidth: 1, strokeDasharray: '3 3' }} />
                  <Area
                    type="monotone"
                    dataKey={m.dataKey}
                    name={m.name}
                    stroke={m.color}
                    strokeWidth={2}
                    fill={`url(#${gradId})`}
                    dot={false}
                    activeDot={{ r: 4, fill: m.color, stroke: '#060a13', strokeWidth: 2 }}
                    style={{ filter: `drop-shadow(0 0 6px ${m.color}80)` }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          );
        })}
      </div>
    </div>
  );
}