import React, { useEffect, useState } from 'react';
import { listDevices, getMaintenance } from '../services/api';

export default function Maintenance() {
  const [rows, setRows] = useState([]);

  useEffect(() => {
    (async () => {
      const { data } = await listDevices();
      const all = await Promise.all(
        data.devices.map(async (d) => {
          const m = await getMaintenance(d.id);
          return m.data.maintenance.map((rec) => ({ ...rec, device_name: d.name, filter_capacity_l: d.filter_capacity_l, liters_lifetime: d.liters_lifetime }));
        })
      );
      const flat = all.flat().sort((a, b) => new Date(b.performed_at) - new Date(a.performed_at));
      setRows(flat);
    })();
  }, []);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Maintenance</h1>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-gray-400 border-b border-gray-100 dark:border-gray-800">
              <th className="py-2">Device</th>
              <th>Type</th>
              <th>Notes</th>
              <th>Liters at Service</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-gray-50 dark:border-gray-900">
                <td className="py-2">{r.device_name}</td>
                <td className="capitalize">{r.type.replace('_', ' ')}</td>
                <td>{r.notes}</td>
                <td>{r.liters_at_service ?? '—'}</td>
                <td className="text-gray-400">{new Date(r.performed_at).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <div className="text-sm text-gray-400 py-4">No maintenance records yet. Log service events from a device's detail page.</div>}
      </div>
    </div>
  );
}
