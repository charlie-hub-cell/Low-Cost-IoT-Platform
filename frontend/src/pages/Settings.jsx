import React from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';

export default function Settings() {
  const { user } = useAuth();
  const { dark, toggle } = useTheme();

  return (
    <div className="space-y-6 max-w-lg">
      <h1 className="text-2xl font-semibold">Settings</h1>

      <div className="card space-y-2">
        <h2 className="font-medium">Account</h2>
        <div className="text-sm text-gray-500">Name: {user?.name}</div>
        <div className="text-sm text-gray-500">Email: {user?.email}</div>
        <div className="text-sm text-gray-500 capitalize">Role: {user?.role}</div>
      </div>

      <div className="card flex items-center justify-between">
        <div>
          <h2 className="font-medium">Appearance</h2>
          <p className="text-sm text-gray-500">Toggle dark/light mode for this dashboard.</p>
        </div>
        <button onClick={toggle} className="px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 text-sm">
          {dark ? 'Switch to Light' : 'Switch to Dark'}
        </button>
      </div>

      <div className="card">
        <h2 className="font-medium mb-1">Notifications</h2>
        <p className="text-sm text-gray-500">
          EXTENSION POINT: connect Email / SMS / WhatsApp / Push providers in
          <code className="mx-1 px-1 rounded bg-gray-100 dark:bg-gray-800">backend/src/utils/alerts.js</code>
          — this is where per-user notification preferences would be read and dispatched.
        </p>
      </div>
    </div>
  );
}
