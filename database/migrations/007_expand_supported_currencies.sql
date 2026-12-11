-- Expand allowed currency codes on users.primary_currency and services.currency
-- to match application SUPPORTED_CURRENCIES (including TRY, GBP, CNY, CHF, JPY, CAD, PLN).

DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'users'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%primary_currency%'
  LOOP
    EXECUTE format('ALTER TABLE users DROP CONSTRAINT IF EXISTS %I', r.conname);
  END LOOP;

  ALTER TABLE users
    ADD CONSTRAINT users_primary_currency_check
    CHECK (primary_currency IN ('RUB','USD','EUR','GBP','TRY','KZT','BYN','AED','CNY','CHF','JPY','CAD','PLN'));

  FOR r IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'services'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%currency%'
  LOOP
    EXECUTE format('ALTER TABLE services DROP CONSTRAINT IF EXISTS %I', r.conname);
  END LOOP;

  ALTER TABLE services
    ADD CONSTRAINT services_currency_check
    CHECK (currency IN ('RUB','USD','EUR','GBP','TRY','KZT','BYN','AED','CNY','CHF','JPY','CAD','PLN'));
END
$$;
