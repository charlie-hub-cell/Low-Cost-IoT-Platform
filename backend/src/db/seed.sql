INSERT INTO roles (name) VALUES ('administrator'), ('operator'), ('viewer')
ON CONFLICT (name) DO NOTHING;

-- Sample device so the dashboard isn't empty on first run.
-- The default admin user is created at backend startup (see src/bootstrap.js)
-- so its password hash is always generated fresh with bcryptjs, never hardcoded.
INSERT INTO devices (device_uid, name, location, mode, turbidity_threshold, filter_capacity_l, status)
SELECT 'WP-DEV-001', 'Community Hall Unit', 'Kisumu, Kenya', 'auto', 5.0, 20000, 'offline'
WHERE NOT EXISTS (SELECT 1 FROM devices WHERE device_uid = 'WP-DEV-001');
