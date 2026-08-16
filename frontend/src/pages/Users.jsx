import React, { useEffect, useState } from 'react';
import { listUsers, updateUser, deleteUser, registerUser } from '../services/api';
import { useAuth } from '../context/AuthContext.jsx';

export default function Users() {
  const { user } = useAuth();
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'viewer' });
  const [error, setError] = useState('');
  const isAdmin = user?.role === 'administrator';

  async function load() {
    const { data } = await listUsers();
    setUsers(data.users);
  }
  useEffect(() => { load(); }, []);

  async function handleCreate(e) {
    e.preventDefault();
    setError('');
    try {
      await registerUser(form);
      setForm({ name: '', email: '', password: '', role: 'viewer' });
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create user');
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">User Management</h1>

      {isAdmin && (
        <form onSubmit={handleCreate} className="card grid md:grid-cols-5 gap-3 items-end">
          <input required placeholder="Name" className="rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent px-3 py-2 text-sm"
            value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input required type="email" placeholder="Email" className="rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent px-3 py-2 text-sm"
            value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <input required type="password" placeholder="Password" className="rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent px-3 py-2 text-sm"
            value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <select className="rounded-lg border border-gray-300 dark:border-gray-700 bg-transparent px-3 py-2 text-sm"
            value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            <option value="viewer">Viewer</option>
            <option value="operator">Operator</option>
            <option value="administrator">Administrator</option>
          </select>
          <button className="rounded-lg bg-brand-500 text-white py-2 text-sm">Add User</button>
          {error && <div className="text-sm text-red-600 col-span-full">{error}</div>}
        </form>
      )}

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-gray-400 border-b border-gray-100 dark:border-gray-800">
              <th className="py-2">Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Status</th>
              {isAdmin && <th></th>}
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b border-gray-50 dark:border-gray-900">
                <td className="py-2">{u.name}</td>
                <td>{u.email}</td>
                <td className="capitalize">
                  {isAdmin ? (
                    <select value={u.role} onChange={(e) => updateUser(u.id, { role: e.target.value }).then(load)}
                      className="bg-transparent border border-gray-300 dark:border-gray-700 rounded-lg px-2 py-1 text-xs">
                      <option value="viewer">viewer</option>
                      <option value="operator">operator</option>
                      <option value="administrator">administrator</option>
                    </select>
                  ) : u.role}
                </td>
                <td>{u.is_active ? 'Active' : 'Disabled'}</td>
                {isAdmin && (
                  <td>
                    <button onClick={() => deleteUser(u.id).then(load)} className="text-xs text-red-600">Delete</button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
