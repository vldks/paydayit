import test from 'node:test';
import assert from 'node:assert/strict';

import { loadDomainServicesForTelegramUser, QueryLike } from '../src/utils/domain-preview';

test('loadDomainServicesForTelegramUser resolves internal user id before querying services', async () => {
    const calls: Array<{ text: string; params?: any[] }> = [];

    const query: QueryLike = async (text: string, params?: any[]) => {
        calls.push({ text, params });

        if (text.includes('FROM users')) {
            return { rows: [{ id: 'user-uuid-1' }] };
        }

        if (text.includes('FROM services')) {
            assert.equal(params?.[0], 'user-uuid-1');
            return {
                rows: [
                    { id: 'svc-1', name: 'existing.ru', end_date: '2027-05-04' },
                ],
            };
        }

        throw new Error(`Unexpected query: ${text}`);
    };

    const rows = await loadDomainServicesForTelegramUser(6980193305, query);

    assert.deepEqual(rows, [
        { id: 'svc-1', name: 'existing.ru', end_date: '2027-05-04' },
    ]);
    assert.equal(calls.length, 2);
    assert.match(calls[0].text, /from users/i);
    assert.match(calls[1].text, /from services/i);
});
