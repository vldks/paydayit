-- Audit hardening, service archive support, personal API tokens, and operational hygiene.

DO $$ BEGIN
  CREATE ROLE paydayit_worker NOLOGIN NOSUPERUSER NOBYPASSRLS;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 1. Archive support for services
ALTER TABLE services ADD COLUMN IF NOT EXISTS archived_at timestamptz NULL;
CREATE INDEX IF NOT EXISTS idx_services_active_user_end_date
  ON services(user_id, end_date)
  WHERE archived_at IS NULL;

-- 2. Personal API tokens for AI agents / MCP with strict RLS
CREATE TABLE IF NOT EXISTS api_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 80),
  token_prefix text NOT NULL CHECK (char_length(token_prefix) BETWEEN 8 AND 20),
  token_hash char(64) UNIQUE NOT NULL,
  scope text NOT NULL DEFAULT 'services:write' CHECK (scope IN ('services:read', 'services:write')),
  expires_at timestamptz NULL,
  last_used_at timestamptz NULL,
  revoked_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_api_tokens_user_active
  ON api_tokens(user_id, created_at DESC)
  WHERE revoked_at IS NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON api_tokens TO paydayit_app;
ALTER TABLE api_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_tokens FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS api_tokens_isolation_policy ON api_tokens;
CREATE POLICY api_tokens_isolation_policy ON api_tokens FOR ALL TO paydayit_app
  USING (user_id::text = current_setting('app.current_user_id', true))
  WITH CHECK (user_id::text = current_setting('app.current_user_id', true));

-- 3. Do not overwrite user-selected language_code on subsequent requests
CREATE OR REPLACE FUNCTION app_bootstrap_user(p_telegram_id bigint, p_language_code text)
RETURNS SETOF users LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO users (telegram_id, language_code, last_active_at)
  VALUES (p_telegram_id, CASE WHEN p_language_code = 'ru' THEN 'ru' ELSE 'en' END, now())
  ON CONFLICT (telegram_id) DO UPDATE SET last_active_at = now(), updated_at = now();
  RETURN QUERY SELECT u.* FROM users u WHERE u.telegram_id = p_telegram_id;
END $$;
REVOKE ALL ON FUNCTION app_bootstrap_user(bigint, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_bootstrap_user(bigint, text) TO paydayit_app;

-- 4. Token authentication lookup (returns single owner identity for RLS scoping)
CREATE OR REPLACE FUNCTION app_authenticate_api_token(p_token_hash text)
RETURNS TABLE(
  token_id uuid,
  user_id uuid,
  telegram_id bigint,
  language_code text,
  primary_currency char(3),
  scope text
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_row record;
BEGIN
  SELECT t.id AS token_id, u.id AS user_id, u.telegram_id, u.language_code, u.primary_currency, t.scope
  INTO v_row
  FROM api_tokens t
  JOIN users u ON u.id = t.user_id
  WHERE t.token_hash = p_token_hash
    AND t.revoked_at IS NULL
    AND (t.expires_at IS NULL OR t.expires_at > now())
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  UPDATE api_tokens SET last_used_at = now() WHERE id = v_row.token_id;
  UPDATE users SET last_active_at = now() WHERE id = v_row.user_id;

  RETURN QUERY SELECT v_row.token_id, v_row.user_id, v_row.telegram_id, v_row.language_code, v_row.primary_currency, v_row.scope;
END $$;
REVOKE ALL ON FUNCTION app_authenticate_api_token(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_authenticate_api_token(text) TO paydayit_app;

-- 5. Aggregate project stats without user-level RLS skew (for admin-token route only)
CREATE OR REPLACE FUNCTION app_project_stats()
RETURNS TABLE(
  total_users bigint,
  new_users_24h bigint,
  active_users_24h bigint,
  total_assets bigint,
  active_assets bigint,
  archived_assets bigint,
  webapp_opens_24h bigint
)
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT
    (SELECT count(*) FROM users),
    (SELECT count(*) FROM users WHERE created_at > now() - interval '24 hours'),
    (SELECT count(*) FROM users WHERE last_active_at > now() - interval '24 hours'),
    (SELECT count(*) FROM services),
    (SELECT count(*) FROM services WHERE archived_at IS NULL),
    (SELECT count(*) FROM services WHERE archived_at IS NOT NULL),
    (SELECT count(*) FROM analytics_events WHERE event_name = 'webapp_open' AND created_at > now() - interval '24 hours');
$$;
REVOKE ALL ON FUNCTION app_project_stats() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_project_stats() TO paydayit_app;

-- 6. Tighten worker SECURITY DEFINER functions and exclude archived services from alerts
CREATE OR REPLACE FUNCTION worker_due_services(p_date date)
RETURNS TABLE(service_id uuid, telegram_id bigint, name text, url text, login text, language_code text, category service_category)
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT s.id, u.telegram_id, s.name, s.url, s.login, u.language_code, s.category
  FROM services s JOIN users u ON u.id = s.user_id
  WHERE s.end_date = p_date AND s.archived_at IS NULL;
$$;

CREATE OR REPLACE FUNCTION worker_user_language(p_telegram_id bigint)
RETURNS text
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT u.language_code FROM users u WHERE u.telegram_id = p_telegram_id LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION worker_cleanup_old_records(p_analytics_days int DEFAULT 90, p_deliveries_days int DEFAULT 365)
RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  DELETE FROM analytics_events WHERE created_at < now() - make_interval(days => GREATEST(1, p_analytics_days));
  DELETE FROM notification_deliveries WHERE sent_at < now() - make_interval(days => GREATEST(7, p_deliveries_days));
$$;

REVOKE ALL ON FUNCTION worker_due_services(date) FROM PUBLIC;
REVOKE ALL ON FUNCTION worker_reserve_delivery(uuid, smallint, date) FROM PUBLIC;
REVOKE ALL ON FUNCTION worker_release_delivery(uuid, smallint, date) FROM PUBLIC;
REVOKE ALL ON FUNCTION worker_user_language(bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION worker_cleanup_old_records(int, int) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION
  worker_due_services(date),
  worker_reserve_delivery(uuid, smallint, date),
  worker_release_delivery(uuid, smallint, date),
  worker_user_language(bigint),
  worker_cleanup_old_records(int, int)
TO paydayit_worker;

-- 7. Analytics query performance index
CREATE INDEX IF NOT EXISTS idx_analytics_event_name_created_at
  ON analytics_events(event_name, created_at DESC);
