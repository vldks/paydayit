CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$ BEGIN
  CREATE TYPE service_category AS ENUM ('server', 'domain', 'saas', 'ai', 'ssl', 'hosting', 'vpn', 'other');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;


CREATE OR REPLACE FUNCTION update_modified_column() RETURNS trigger AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  telegram_id bigint UNIQUE NOT NULL,
  language_code text NOT NULL DEFAULT 'ru' CHECK (language_code IN ('ru', 'en')),
  timezone text NOT NULL DEFAULT 'UTC',
  primary_currency char(3) NOT NULL DEFAULT 'RUB' CHECK (primary_currency IN ('RUB','USD','EUR','KZT','BYN','AED')),
  last_active_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category service_category NOT NULL DEFAULT 'other',
  name text NOT NULL CHECK (trim(name) <> ''),
  end_date date NOT NULL,
  price numeric(14,2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  currency char(3) NOT NULL DEFAULT 'RUB' CHECK (currency IN ('RUB','USD','EUR','KZT','BYN','AED')),
  url text,
  login text CHECK (login IS NULL OR char_length(login) <= 255),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS exchange_rates (
  code char(3) PRIMARY KEY,
  rate numeric(20,8) NOT NULL CHECK (rate > 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS analytics_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  event_name text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS notification_deliveries (
  service_id uuid NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  alert_days smallint NOT NULL CHECK (alert_days IN (0, 1, 7, 30)),
  due_date date NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (service_id, alert_days, due_date)
);

CREATE INDEX IF NOT EXISTS idx_services_user_end_date ON services(user_id, end_date) INCLUDE (id, name, category, price, currency);
CREATE INDEX IF NOT EXISTS idx_services_end_date ON services(end_date) INCLUDE (id, user_id, name);
CREATE INDEX IF NOT EXISTS idx_analytics_created_at ON analytics_events(created_at);

CREATE OR REPLACE FUNCTION app_bootstrap_user(p_telegram_id bigint, p_language_code text)
RETURNS SETOF users LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO users (telegram_id, language_code)
  VALUES (p_telegram_id, CASE WHEN p_language_code = 'ru' THEN 'ru' ELSE 'en' END)
  ON CONFLICT (telegram_id) DO UPDATE SET language_code = EXCLUDED.language_code, updated_at = now();
  RETURN QUERY SELECT u.* FROM users u WHERE u.telegram_id = p_telegram_id;
END $$;

DROP TRIGGER IF EXISTS set_users_updated_at ON users;
CREATE TRIGGER set_users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION update_modified_column();
DROP TRIGGER IF EXISTS set_services_updated_at ON services;
CREATE TRIGGER set_services_updated_at BEFORE UPDATE ON services FOR EACH ROW EXECUTE FUNCTION update_modified_column();

DO $$ BEGIN CREATE ROLE paydayit_app NOLOGIN NOSUPERUSER NOBYPASSRLS; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
GRANT USAGE ON SCHEMA public TO paydayit_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON users, services, exchange_rates, analytics_events, notification_deliveries TO paydayit_app;
REVOKE ALL ON FUNCTION app_bootstrap_user(bigint, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_bootstrap_user(bigint, text) TO paydayit_app;

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE users FORCE ROW LEVEL SECURITY;
ALTER TABLE services ENABLE ROW LEVEL SECURITY;
ALTER TABLE services FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS users_isolation_policy ON users;
CREATE POLICY users_isolation_policy ON users FOR ALL TO paydayit_app
  USING (telegram_id::text = current_setting('app.current_telegram_id', true))
  WITH CHECK (telegram_id::text = current_setting('app.current_telegram_id', true));
DROP POLICY IF EXISTS services_isolation_policy ON services;
CREATE POLICY services_isolation_policy ON services FOR ALL TO paydayit_app
  USING (user_id::text = current_setting('app.current_user_id', true))
  WITH CHECK (user_id::text = current_setting('app.current_user_id', true));
