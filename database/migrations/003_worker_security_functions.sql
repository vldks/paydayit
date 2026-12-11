CREATE OR REPLACE FUNCTION worker_due_services(p_date date)
RETURNS TABLE(service_id uuid, telegram_id bigint, name text, url text, login text, language_code text, category service_category)
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT s.id, u.telegram_id, s.name, s.url, s.login, u.language_code, s.category
  FROM services s JOIN users u ON u.id = s.user_id WHERE s.end_date = p_date;
$$;
CREATE OR REPLACE FUNCTION worker_reserve_delivery(p_service_id uuid, p_alert_days smallint, p_due_date date)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO notification_deliveries(service_id, alert_days, due_date) VALUES ($1, $2, $3)
  ON CONFLICT DO NOTHING RETURNING true;
$$;
CREATE OR REPLACE FUNCTION worker_release_delivery(p_service_id uuid, p_alert_days smallint, p_due_date date)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  DELETE FROM notification_deliveries WHERE service_id=$1 AND alert_days=$2 AND due_date=$3;
$$;
GRANT SELECT, INSERT, UPDATE ON exchange_rates TO paydayit_worker;
GRANT EXECUTE ON FUNCTION worker_due_services(date), worker_reserve_delivery(uuid, smallint, date), worker_release_delivery(uuid, smallint, date) TO paydayit_worker;
