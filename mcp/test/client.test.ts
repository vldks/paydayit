import test from 'node:test';
import assert from 'node:assert/strict';

import { PayDayItClient } from '../src/client.ts';

test('PayDayItClient sends Bearer auth, builds queries, and redacts token on errors', async () => {
    const requests: Array<{ url: string; method: string; auth: string | null; body?: string }> = [];
    const secretToken = 'pdit_secret_example_token_value_12345';

    const mockFetch: typeof fetch = async (input, init) => {
        const headers = new Headers(init?.headers);
        const url = String(input);
        requests.push({
            url,
            method: init?.method || 'GET',
            auth: headers.get('Authorization'),
            body: typeof init?.body === 'string' ? init.body : undefined,
        });

        if (url.includes('fail-id')) {
            return new Response(JSON.stringify({ error: `Rejected token ${secretToken}` }), {
                status: 403,
                headers: { 'Content-Type': 'application/json' },
            });
        }

        return new Response(JSON.stringify([{ id: 'svc-1', name: 'VPS', end_date: '2027-01-01' }]), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
        });
    };

    const client = new PayDayItClient({
        apiUrl: 'https://api.example.com/',
        token: secretToken,
        fetchImpl: mockFetch,
    });

    const list = await client.listServices({
        status: 'archived',
        category: 'server',
        search: 'hetzner',
        expiring_within_days: 7,
    });
    assert.equal(list.length, 1);
    assert.equal(
        requests[0].url,
        'https://api.example.com/api/services?status=archived&category=server&search=hetzner&expiring_days=7',
    );
    assert.equal(requests[0].auth, `Bearer ${secretToken}`);

    await client.archiveService('01900000-0000-7000-8000-000000000001');
    assert.equal(
        requests[1].url,
        'https://api.example.com/api/services/01900000-0000-7000-8000-000000000001/archive',
    );
    assert.equal(requests[1].method, 'POST');

    await client.updateService('01900000-0000-7000-8000-000000000001', { price: 25 });
    assert.equal(requests[2].method, 'PATCH');
    assert.equal(requests[2].body, JSON.stringify({ price: 25 }));

    await assert.rejects(
        () => client.getService('fail-id'),
        (err: Error) => {
            assert.ok(!err.message.includes(secretToken), 'Token leaked in error message');
            assert.ok(err.message.includes('[REDACTED]'));
            return true;
        },
    );
});

test('PayDayItClient rejects unsupported protocols', () => {
    assert.throws(() => new PayDayItClient({ apiUrl: 'ftp://example.com', token: 'pdit_12345678901234567890' }));
});
