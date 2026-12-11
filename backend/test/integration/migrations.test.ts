import test from 'node:test';
import assert from 'node:assert/strict';
import { Pool } from 'pg';

const databaseUrl = process.env.DATABASE_URL;

test('migrations provision the runtime schema', { skip: !databaseUrl }, async () => {
    const pool = new Pool({ connectionString: databaseUrl });
    try {
        const tables = await pool.query<{ table_name: string }>(
            "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('users', 'services', 'api_tokens', 'exchange_rates', 'analytics_events', 'notification_deliveries')",
        );
        assert.equal(tables.rows.length, 6);

        const archiveColumn = await pool.query<{ column_name: string }>(
            "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'services' AND column_name = 'archived_at'",
        );
        assert.equal(archiveColumn.rows.length, 1);

        const rls = await pool.query<{ relname: string }>(
            "SELECT relname FROM pg_class WHERE relname IN ('users', 'services', 'api_tokens') AND relrowsecurity AND relforcerowsecurity",
        );
        assert.equal(rls.rows.length, 3);

        const roles = await pool.query<{ rolname: string }>(
            "SELECT rolname FROM pg_roles WHERE rolname IN ('paydayit_app', 'paydayit_worker')",
        );
        assert.equal(roles.rows.length, 2);
    } finally { await pool.end(); }
});
