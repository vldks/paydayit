import { Pool, QueryResult } from 'pg';
import dotenv from 'dotenv';
import path from 'path';
import { AsyncLocalStorage } from 'node:async_hooks';
import { shiftCalendarDate } from '../utils/validation';

export interface DbExecutor {
    query: (text: string, params?: any[]) => Promise<any>;
}

type MockModule = {
    mockQuery: (text: string, params?: any[]) => Promise<QueryResult>;
    resetMockData: () => void;
};

let cachedMockModule: MockModule | null = null;
function getMockDb(): MockModule {
    if (!cachedMockModule) {
        // Lazy-load mock implementation only in MOCK_DB=true (dev/test) so production never loads it.
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        cachedMockModule = require('./mock') as MockModule;
    }
    return cachedMockModule;
}

const requestScope = new AsyncLocalStorage<{
    query: (text: string, params?: any[]) => Promise<any>;
    commit: () => Promise<void>;
    rollback: () => Promise<void>;
}>();

// Load .env from project root if not running in Docker
if (!process.env.DATABASE_URL) {
    dotenv.config({ path: path.resolve(__dirname, '../../.env') });
}

// Real DB logic: prefer DATABASE_URL so worker connects as worker role even when APP_DATABASE_URL is present in .env.
let pool: Pool | null = null;
const isMock = process.env.MOCK_DB === 'true';
const primaryConnectionString = process.env.DATABASE_URL || process.env.APP_DATABASE_URL;

if (!isMock) {
    pool = new Pool({
        connectionString: primaryConnectionString,
    });

    pool.on('error', (err) => {
        console.error('Unexpected error on idle DB client:', err);
    });
} else {
    console.warn('\x1b[33m%s\x1b[0m', '⚠️  RUNNING IN MOCK DB MODE');
}
console.log('[DB] isMock initialization:', isMock);

const appPool =
    !isMock && process.env.APP_DATABASE_URL && process.env.APP_DATABASE_URL !== primaryConnectionString
        ? new Pool({ connectionString: process.env.APP_DATABASE_URL })
        : pool;

if (appPool && appPool !== pool) {
    appPool.on('error', (err) => {
        console.error('Unexpected error on app DB idle client:', err);
    });
}

async function openScopedClient(targetPool: Pool | null, telegramId: number, userId?: string) {
    const client =
        process.env.MOCK_DB === 'true'
            ? ({ query: (text: string, params?: any[]) => getMockDb().mockQuery(text, params), release: () => {} } as any)
            : await targetPool!.connect();
    await client.query('BEGIN');
    if (process.env.MOCK_DB !== 'true') {
        await client.query("SELECT set_config('app.current_telegram_id', $1, true)", [String(telegramId)]);
        if (userId) await client.query("SELECT set_config('app.current_user_id', $1, true)", [userId]);
    }
    let closed = false;
    return {
        query: (text: string, params?: any[]) => client.query(text, params),
        commit: async () => {
            if (!closed) {
                closed = true;
                await client.query('COMMIT');
                client.release();
            }
        },
        rollback: async () => {
            if (!closed) {
                closed = true;
                await client.query('ROLLBACK');
                client.release();
            }
        },
    };
}

export const db = {
    query: (text: string, params?: any[]) => {
        const scoped = requestScope.getStore();
        if (scoped) return scoped.query(text, params);
        if (process.env.MOCK_DB === 'true') return getMockDb().mockQuery(text, params);
        return pool!.query(text, params);
    },
    querySystem: (text: string, params?: any[]) => {
        if (process.env.MOCK_DB === 'true') return getMockDb().mockQuery(text, params);
        return pool!.query(text, params);
    },
    getClient: () => {
        const scoped = requestScope.getStore();
        if (scoped) {
            return {
                query: (text: string, params?: any[]) => {
                    if (/^\s*(begin|commit|rollback)\s*$/i.test(text)) {
                        return Promise.resolve({ rows: [], rowCount: 0, command: text.trim().toUpperCase() });
                    }
                    return scoped.query(text, params);
                },
                release: () => {},
            } as any;
        }
        if (process.env.MOCK_DB === 'true') {
            return {
                query: (text: string, params?: any[]) => getMockDb().mockQuery(text, params),
                release: () => {},
            } as any;
        }
        return pool!.connect();
    },
    beginScoped: (telegramId: number, userId?: string) => openScopedClient(pool, telegramId, userId),
    beginAppScoped: (telegramId: number, userId?: string) => openScopedClient(appPool, telegramId, userId),
    enterScope: (scope: {
        query: (text: string, params?: any[]) => Promise<any>;
        commit: () => Promise<void>;
        rollback: () => Promise<void>;
    }) => requestScope.enterWith(scope),
    clearScope: () => requestScope.disable(),
    end: async () => {
        if (process.env.MOCK_DB === 'true') return;
        const promises: Array<Promise<void>> = [];
        if (pool) promises.push(pool.end());
        if (appPool && appPool !== pool) promises.push(appPool.end());
        await Promise.all(promises);
    },
    __mockResetForTests: () => {
        if (cachedMockModule) {
            cachedMockModule.resetMockData();
        }
    },
};

export { shiftCalendarDate };
