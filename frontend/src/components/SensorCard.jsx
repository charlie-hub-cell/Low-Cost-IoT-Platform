import React from 'react';

export default function SensorCard({ label, value, unit, badge, badgeColor = 'gray' }) {
  const badgeClasses = {
    green: 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400',
    red: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400',
    amber: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400',
    gray: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
  };

  return (
    <div className="card flex flex-col gap-1">
      <div className="text-xs uppercase tracking-wide text-gray-400">{label}</div>
      <div className="flex items-baseline gap-1">
        <span className="text-2xl font-semibold">{value ?? '—'}</span>
        {unit && <span className="text-sm text-gray-400">{unit}</span>}
      </div>
      {badge && (
        <span className={`text-xs w-fit px-2 py-0.5 rounded-full font-medium ${badgeClasses[badgeColor]}`}>
          {badge}
        </span>
      )}
    </div>
  );
}
