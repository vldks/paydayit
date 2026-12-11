import test from 'node:test';
import assert from 'node:assert/strict';

test('syncDomainBulkServices creates new domains, updates renewed ones, and leaves unchanged ones intact', async () => {
    const originalMockDb = process.env.MOCK_DB;
    process.env.MOCK_DB = 'true';

    try {
        const { db } = await import('../src/db');
        const { syncDomainBulkServices } = await import('../src/services/domain-bulk-sync');

        const userRes = await db.query(
            'INSERT INTO users (telegram_id, language_code) VALUES ($1, $2) RETURNING *',
            [987654321, 'en'],
        );
        const userId = userRes.rows[0].id;

        await db.query(
            'INSERT INTO services (user_id, category, name, end_date, url, login, price, currency) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *',
            [userId, 'domain', 'example.com', '2026-04-10', 'Registrar A', '', 0, 'RUB'],
        );
        await db.query(
            'INSERT INTO services (user_id, category, name, end_date, url, login, price, currency) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *',
            [userId, 'domain', 'old.com', '2026-05-01', 'Registrar B', '', 0, 'RUB'],
        );

        const result = await syncDomainBulkServices(userId, [
            { name: 'example.com', end_date: '2026-05-10', url: 'Registrar A', login: '' },
            { name: 'old.com', end_date: '2026-05-01', url: 'Registrar B', login: '' },
            { name: 'new.com', end_date: '2026-06-01', url: 'Registrar C', login: '' },
        ]);

        assert.deepEqual(result.created, 1);
        assert.deepEqual(result.updated, 1);
        assert.deepEqual(result.unchanged, 1);

        const updated = result.items.find((item) => item.name === 'example.com');
        const unchanged = result.items.find((item) => item.name === 'old.com');
        const created = result.items.find((item) => item.name === 'new.com');

        assert.equal(updated?.action, 'updated');
        assert.equal(unchanged?.action, 'unchanged');
        assert.equal(created?.action, 'created');

        const updatedRow = await db.query('SELECT * FROM services WHERE id = $1', [updated?.serviceId]);
        const unchangedRow = await db.query('SELECT * FROM services WHERE id = $1', [unchanged?.serviceId]);
        const createdRow = await db.query('SELECT * FROM services WHERE id = $1', [result.createdRows[0].id]);

        assert.equal(updatedRow.rows[0].end_date, '2026-05-10');
        assert.equal(unchangedRow.rows[0].end_date, '2026-05-01');
        assert.equal(createdRow.rows[0].name, 'new.com');
        assert.equal(createdRow.rows[0].end_date, '2026-06-01');
    } finally {
        if (originalMockDb === undefined) {
            delete process.env.MOCK_DB;
        } else {
            process.env.MOCK_DB = originalMockDb;
        }
    }
});
