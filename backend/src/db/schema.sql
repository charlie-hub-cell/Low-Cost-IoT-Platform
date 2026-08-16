-- ============================================================
-- Water Purification Platform — Normalized Schema
-- Applied automatically on first Postgres container boot.
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ---------- Roles & Users ----------
CREATE TABLE roles (
    id          SERIAL PRIMARY KEY,
    name        VARCHAR(30) UNIQUE NOT NULL   -- administrator | operator | viewer
);

CREATE TABLE users (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name          VARCHAR(120) NOT NULL,
    email         VARCHAR(160) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role_id       INTEGER NOT NULL REFERENCES roles(id),
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- Devices ----------
CREATE TABLE devices (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_uid         VARCHAR(64) UNIQUE NOT NULL,   -- matches firmware DEVICE_ID
    name               VARCHAR(120) NOT NULL,
    location            VARCHAR(200),
    latitude           DOUBLE PRECISION,
    longitude          DOUBLE PRECISION,
    firmware_version   VARCHAR(30),
    mode               VARCHAR(10) NOT NULL DEFAULT 'auto',   -- auto | manual
    turbidity_threshold NUMERIC(6,2) NOT NULL DEFAULT 5.0,     -- NTU
    filter_capacity_l  NUMERIC(10,2) NOT NULL DEFAULT 20000,   -- design life in liters
    status             VARCHAR(10) NOT NULL DEFAULT 'offline', -- online | offline
    last_seen_at       TIMESTAMPTZ,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- device <-> user assignment (many-to-many, for multi-tenant orgs)
CREATE TABLE device_users (
    device_id  UUID REFERENCES devices(id) ON DELETE CASCADE,
    user_id    UUID REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (device_id, user_id)
);

-- ---------- Telemetry ----------
CREATE TABLE sensor_readings (
    id           BIGSERIAL PRIMARY KEY,
    device_id    UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    turbidity_ntu NUMERIC(8,2),
    battery_pct   NUMERIC(5,2),
    battery_v     NUMERIC(5,2),
    external_power BOOLEAN,
    wifi_rssi     INTEGER,
    recorded_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_sensor_readings_device_time ON sensor_readings(device_id, recorded_at DESC);

CREATE TABLE flow_data (
    id           BIGSERIAL PRIMARY KEY,
    device_id    UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    flow_rate_lpm NUMERIC(8,2) NOT NULL,     -- liters per minute, instantaneous
    recorded_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_flow_data_device_time ON flow_data(device_id, recorded_at DESC);

CREATE TABLE water_production (
    id             BIGSERIAL PRIMARY KEY,
    device_id      UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    liters_today   NUMERIC(12,2) NOT NULL DEFAULT 0,
    liters_month   NUMERIC(14,2) NOT NULL DEFAULT 0,
    liters_lifetime NUMERIC(16,2) NOT NULL DEFAULT 0,
    recorded_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_water_production_device_time ON water_production(device_id, recorded_at DESC);

CREATE TABLE battery_status (
    id          BIGSERIAL PRIMARY KEY,
    device_id   UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    voltage     NUMERIC(5,2),
    percentage  NUMERIC(5,2),
    charging    BOOLEAN,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_battery_status_device_time ON battery_status(device_id, recorded_at DESC);

-- ---------- Commands (remote control) ----------
CREATE TABLE commands (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id   UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    issued_by   UUID REFERENCES users(id),
    command     VARCHAR(40) NOT NULL,   -- pump_on | pump_off | valve_open | valve_close | set_mode | set_threshold | restart | ota_update
    payload     JSONB,
    status      VARCHAR(20) NOT NULL DEFAULT 'pending', -- pending | acked | failed
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    acked_at    TIMESTAMPTZ
);
CREATE INDEX idx_commands_device_time ON commands(device_id, created_at DESC);

-- ---------- Alerts ----------
CREATE TABLE alerts (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id   UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    type        VARCHAR(50) NOT NULL,   -- device_offline | high_turbidity | low_battery | pump_failure | ...
    severity    VARCHAR(10) NOT NULL DEFAULT 'info', -- info | warning | critical
    message     TEXT NOT NULL,
    is_resolved BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    resolved_at TIMESTAMPTZ
);
CREATE INDEX idx_alerts_device_time ON alerts(device_id, created_at DESC);

-- ---------- Event / Audit Log ----------
CREATE TABLE event_logs (
    id          BIGSERIAL PRIMARY KEY,
    device_id   UUID REFERENCES devices(id) ON DELETE CASCADE,
    user_id     UUID REFERENCES users(id),
    event_type  VARCHAR(60) NOT NULL,   -- login | command_issued | mode_changed | ota_update | ...
    description TEXT,
    metadata    JSONB,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_event_logs_time ON event_logs(created_at DESC);

-- ---------- Maintenance ----------
CREATE TABLE maintenance_records (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id     UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    performed_by  UUID REFERENCES users(id),
    type          VARCHAR(60) NOT NULL,  -- filter_replacement | inspection | repair
    notes         TEXT,
    liters_at_service NUMERIC(14,2),
    performed_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------- Firmware / OTA ----------
CREATE TABLE firmware_versions (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    version     VARCHAR(30) UNIQUE NOT NULL,
    notes       TEXT,
    file_url    TEXT,                 -- EXTENSION: point to object storage (S3/MinIO)
    checksum    VARCHAR(128),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE ota_update_history (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id          UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
    firmware_version_id UUID REFERENCES firmware_versions(id),
    initiated_by       UUID REFERENCES users(id),
    status             VARCHAR(20) NOT NULL DEFAULT 'pending', -- pending | success | failed
    started_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at        TIMESTAMPTZ
);

-- ---------- Triggers ----------
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_devices_updated_at BEFORE UPDATE ON devices
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
