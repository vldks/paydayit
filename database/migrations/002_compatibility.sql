-- Additive compatibility migration for databases created by the legacy init.sql.
ALTER TABLE users ADD COLUMN IF NOT EXISTS primary_currency char(3) NOT NULL DEFAULT 'RUB';
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_active_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE services ADD COLUMN IF NOT EXISTS price numeric(14,2) NOT NULL DEFAULT 0;
ALTER TABLE services ADD COLUMN IF NOT EXISTS currency char(3) NOT NULL DEFAULT 'RUB';
CREATE TABLE IF NOT EXISTS exchange_rates (code char(3) PRIMARY KEY, rate numeric(20,8) NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS analytics_events (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid REFERENCES users(id) ON DELETE SET NULL, event_name text NOT NULL, metadata jsonb NOT NULL DEFAULT '{}'::jsonb, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS notification_deliveries (service_id uuid NOT NULL REFERENCES services(id) ON DELETE CASCADE, alert_days smallint NOT NULL, due_date date NOT NULL, sent_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(service_id, alert_days, due_date));
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE services ENABLE ROW LEVEL SECURITY;
