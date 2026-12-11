-- Align app_authenticate_api_token return column types with both legacy varchar(3) and fresh char(3) users tables.
DROP FUNCTION IF EXISTS app_authenticate_api_token(text);

CREATE FUNCTION app_authenticate_api_token(p_token_hash text)
RETURNS TABLE(
  token_id uuid,
  user_id uuid,
  telegram_id bigint,
  language_code text,
  primary_currency text,
  scope text
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_row record;
BEGIN
  SELECT
    t.id AS token_id,
    u.id AS user_id,
    u.telegram_id,
    u.language_code::text AS language_code,
    COALESCE(u.primary_currency, 'RUB')::text AS primary_currency,
    t.scope::text AS scope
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
