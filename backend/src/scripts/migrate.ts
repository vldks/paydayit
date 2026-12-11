import fs from 'node:fs/promises';
import path from 'node:path';
import { Pool } from 'pg';

const migrationsDir = path.resolve(process.cwd(), '../database/migrations');

async function main() {
    const connectionString = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
    if (!connectionString) throw new Error('MIGRATION_DATABASE_URL or DATABASE_URL is required');
    const pool = new Pool({ connectionString });
    try {
        await pool.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
        // Ensure least-privileged runtime roles exist before migration 003 grants privileges on fresh databases.
        await pool.query('DO $$ BEGIN CREATE ROLE paydayit_app NOLOGIN NOSUPERUSER NOBYPASSRLS; EXCEPTION WHEN duplicate_object THEN NULL; END $$');
        await pool.query('DO $$ BEGIN CREATE ROLE paydayit_worker NOLOGIN NOSUPERUSER NOBYPASSRLS; EXCEPTION WHEN duplicate_object THEN NULL; END $$');
        const files = (await fs.readdir(migrationsDir)).filter((name) => name.endsWith('.sql')).sort();
        const applied = new Set((await pool.query<{ name: string }>('SELECT name FROM schema_migrations')).rows.map((row) => row.name));
        if (process.argv.includes('--status')) {
            for (const name of files) console.log(`${applied.has(name) ? 'applied' : 'pending'} ${name}`);
            return;
        }
        for (const name of files) {
            if (applied.has(name)) continue;
            const sql = await fs.readFile(path.join(migrationsDir, name), 'utf8');
            const client = await pool.connect();
            try {
                await client.query('BEGIN');
                await client.query(sql);
                await client.query('INSERT INTO schema_migrations(name) VALUES ($1)', [name]);
                await client.query('COMMIT');
                console.log(`Applied ${name}`);
            } catch (error) {
                await client.query('ROLLBACK');
                throw error;
            } finally { client.release(); }
        }
        const finalApplied = new Set((await pool.query<{ name: string }>('SELECT name FROM schema_migrations')).rows.map((row) => row.name));
        if (process.argv.includes('--verify') && files.some((name) => !finalApplied.has(name))) {
            throw new Error('Pending migrations remain');
        }
        const appPassword = process.env.APP_DB_PASSWORD;
        const workerPassword = process.env.WORKER_DB_PASSWORD;
        if (appPassword || workerPassword) {
            const roleClient = await pool.connect();
            try {
                if (appPassword) {
                    const literal = (await roleClient.query<{ value: string }>('SELECT quote_literal($1) AS value', [appPassword])).rows[0].value;
                    await roleClient.query(`ALTER ROLE paydayit_app LOGIN PASSWORD ${literal}`);
                }
                if (workerPassword) {
                    await roleClient.query('DO $$ BEGIN CREATE ROLE paydayit_worker NOLOGIN NOSUPERUSER NOBYPASSRLS; EXCEPTION WHEN duplicate_object THEN NULL; END $$');
                    const literal = (await roleClient.query<{ value: string }>('SELECT quote_literal($1) AS value', [workerPassword])).rows[0].value;
                    await roleClient.query(`ALTER ROLE paydayit_worker LOGIN PASSWORD ${literal}`);
                }
            } finally { roleClient.release(); }
        }
    } finally { await pool.end(); }
}

main().catch((error) => { console.error(error); process.exit(1); });
