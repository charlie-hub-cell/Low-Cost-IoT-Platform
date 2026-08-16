import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listDevices, createDevice } from '../services/api';
import { useAuth } from '../context/AuthContext.jsx';

export default function Devices() {
  const { user } = useAuth();
  const [devices, setDevices] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ device_uid: '', name: '', location: '' });
  const [error, setError] = useState('');

  async function load() {
    const { data } = await listDevices();
    setDevices(data.devices);
  }

  useEffect(() => {
    load();
  }, []);

  async function handleCreate(e) {
    e.preventDefault();
    setError('');
    try {
      await createDevice(form);
      setForm({ device_uid: '', name: '', location: '' });
      setShowForm(false);
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create device');
    }
  }

  const canManage = user?.role === 'administrator';

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Devices</h1>
        {canManage && (
          <button onClick={() => setShowForm((s) => !s)} className="bg-brand-500 text-white px-4 py-2 rounded-lg text-sm">
            {showForm ? 'Cancel' : '+ Register Device'}
          </button>
        )}
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="card grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div>
            <label className="text-sm">Device UID</label>
            <input required className="w-full mt-1 rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent px-3 py-2"
              value={form.device_uid} onChange={(e) => setForm({ ...form, device_uid: e.target.value })} placeholder="WP-DEV-002" />
          </div>
          <div>
            <label className="text-sm">Name</label>
            <input required className="w-full mt-1 rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent px-3 py-2"
              value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="School Unit" />
          </div>
          <div>
            <label className="text-sm">Location</label>
            <input className="w-full mt-1 rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent px-3 py-2"
              value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="Kisumu" />
          </div>
          <button className="bg-brand-500 text-white rounded-lg py-2">Save</button>
          {error && <div className="text-sm text-red-600 col-span-full">{error}</div>}
        </form>
      )}

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-gray-400 border-b border-gray-100 dark:border-gray-800">
              <th className="py-2">Name</th>
              <th>UID</th>
              <th>Location</th>
              <th>Mode</th>
              <th>Status</th>
              <th>Last Seen</th>
            </tr>
          </thead>
          <tbody>
            {devices.map((d) => (
              <tr key={d.id} className="border-b border-gray-50 dark:border-gray-900 hover:bg-gray-50 dark:hover:bg-gray-900">
                <td className="py-2">
                  <Link to={`/devices/${d.id}`} className="text-brand-600 font-medium">{d.name}</Link>
                </td>
                <td>{d.device_uid}</td>
                <td>{d.location}</td>
                <td className="capitalize">{d.mode}</td>
                <td>
                  <span className={`px-2 py-0.5 rounded-full text-xs ${d.status === 'online' ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400' : 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400'}`}>
                    {d.status}
                  </span>
                </td>
                <td className="text-gray-400">{d.last_seen_at ? new Date(d.last_seen_at).toLocaleString() : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {devices.length === 0 && <div className="text-sm text-gray-400 py-4">No devices yet.</div>}
      </div>
    </div>
  );
}
