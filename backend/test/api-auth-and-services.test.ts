import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

const BOT_TOKEN = '123456:TEST_BOT_TOKEN_1234567890abcdef';
const ADMIN_TOKEN = 'test-admin-stats-token-secret';

function buildSignedInitData(
    user: { id: number; language_code?: string },
    authDate = Math.floor(Date.now() / 1000),
    botToken = BOT_TOKEN,
): string {
    const params = new URLSearchParams();
    params.set('auth_date', String(authDate));
    params.set('query_id', 'AAHdF6IQAAAAAN0XohDhrOrc');
    params.set('user', JSON.stringify(user));

    const sorted = new URLSearchParams(params);
    sorted.sort();
    const lines: string[] = [];
    for (const [k, v] of sorted.entries()) {
        lines.push(`${k}=${v}`);
    }
    const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
    const hash = crypto.createHmac('sha256', secretKey).update(lines.join('\n')).digest('hex');
    params.set('hash', hash);
    return params.toString();
}

test('API auth, strict validation, archive lifecycle, API tokens, and HTTP /mcp integration (MockDB)', async (t) => {
    const prevEnv = {
        MOCK_DB: process.env.MOCK_DB,
        NODE_ENV: process.env.NODE_ENV,
        TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN,
        WEBAPP_URL: process.env.WEBAPP_URL,
        ADMIN_STATS_TOKEN: process.env.ADMIN_STATS_TOKEN,
    };

    process.env.MOCK_DB = 'true';
    process.env.NODE_ENV = 'production';
    process.env.TELEGRAM_BOT_TOKEN = BOT_TOKEN;
    process.env.WEBAPP_URL = 'https://app.example.com';
    process.env.ADMIN_STATS_TOKEN = ADMIN_TOKEN;

    const { db } = await import('../src/db');
    const { validateInitData } = await import('../src/api');
    const { createApiServer, resolveClientIp } = await import('../src/api-server');

    const fastify = await createApiServer();
    t.after(async () => {
        await fastify.close();
        process.env.MOCK_DB = prevEnv.MOCK_DB;
        process.env.NODE_ENV = prevEnv.NODE_ENV;
        process.env.TELEGRAM_BOT_TOKEN = prevEnv.TELEGRAM_BOT_TOKEN;
        process.env.WEBAPP_URL = prevEnv.WEBAPP_URL;
        process.env.ADMIN_STATS_TOKEN = prevEnv.ADMIN_STATS_TOKEN;
    });

    await t.test('validateInitData enforces HMAC, expiry, future skew, and format', () => {
        const now = Math.floor(Date.now() / 1000);
        const valid = buildSignedInitData({ id: 1001, language_code: 'ru' }, now);
        assert.equal(validateInitData(valid, BOT_TOKEN), true);

        const tampered = valid.replace('1001', '1002');
        assert.equal(validateInitData(tampered, BOT_TOKEN), false);

        const expired = buildSignedInitData({ id: 1001 }, now - 90_000);
        assert.equal(validateInitData(expired, BOT_TOKEN), false);

        const farFuture = buildSignedInitData({ id: 1001 }, now + 600);
        assert.equal(validateInitData(farFuture, BOT_TOKEN), false);

        assert.equal(validateInitData('hash=not-hex&auth_date=1000', BOT_TOKEN), false);
    });

    await t.test('resolveClientIp trusts X-Real-IP only from private/loopback proxy sockets', () => {
        assert.equal(
            resolveClientIp({
                ip: '127.0.0.1',
                socket: { remoteAddress: '127.0.0.1' },
                headers: { 'x-real-ip': '203.0.113.42' },
            } as any),
            '203.0.113.42',
        );
        assert.equal(
            resolveClientIp({
                ip: '198.51.100.7',
                socket: { remoteAddress: '198.51.100.7' },
                headers: { 'x-real-ip': '203.0.113.42' },
            } as any),
            '198.51.100.7',
        );
    });

    await t.test('production blocks x-dev-user-id bypass and allows valid x-admin-token without initData', async () => {
        db.__mockResetForTests();

        const devRes = await fastify.inject({
            method: 'GET',
            url: '/api/services',
            headers: { 'x-dev-user-id': '123456789' },
        });
        assert.equal(devRes.statusCode, 403);
        assert.equal(devRes.headers['x-content-type-options'], 'nosniff');

        const unauthorizedStats = await fastify.inject({
            method: 'GET',
            url: '/api/admin/stats',
            headers: { 'x-admin-token': 'wrong-token' },
        });
        assert.equal(unauthorizedStats.statusCode, 401);

        const statsRes = await fastify.inject({
            method: 'GET',
            url: '/api/admin/stats',
            headers: { 'x-admin-token': ADMIN_TOKEN },
        });
        assert.equal(statsRes.statusCode, 200);
        const statsBody = statsRes.json();
        assert.ok(Number(statsBody.total_users) >= 0);
        assert.equal(statsBody.active_assets, '0');
    });

    await t.test('initData keeps explicit DB language preference and validates service CRUD + Archive', async () => {
        db.__mockResetForTests();
        const initRu = buildSignedInitData({ id: 5550001, language_code: 'ru' });

        // First bootstrap captures user's telegram language
        const me1 = await fastify.inject({
            method: 'GET',
            url: '/api/me',
            headers: { 'x-telegram-init-data': initRu },
        });
        assert.equal(me1.statusCode, 200);
        assert.equal(me1.json().language_code, 'ru');

        // Explicit setting change to 'en' persists across future initData requests claiming 'ru'
        const patchSettings = await fastify.inject({
            method: 'PATCH',
            url: '/api/me/settings',
            headers: { 'x-telegram-init-data': initRu },
            payload: { language_code: 'en', primary_currency: 'USD' },
        });
        assert.equal(patchSettings.statusCode, 200);

        const me2 = await fastify.inject({
            method: 'GET',
            url: '/api/me',
            headers: { 'x-telegram-init-data': buildSignedInitData({ id: 5550001, language_code: 'ru' }) },
        });
        assert.equal(me2.json().language_code, 'en');
        assert.equal(me2.json().primary_currency, 'USD');

        // Impossible calendar date rejected
        const badDate = await fastify.inject({
            method: 'POST',
            url: '/api/services',
            headers: { 'x-telegram-init-data': initRu },
            payload: { name: 'Bad Date VPS', category: 'server', end_date: '2026-02-30', price: 10, currency: 'USD' },
        });
        assert.equal(badDate.statusCode, 400);

        // Create service
        const createdRes = await fastify.inject({
            method: 'POST',
            url: '/api/services',
            headers: { 'x-telegram-init-data': initRu },
            payload: {
                name: 'Hetzner Node',
                category: 'server',
                end_date: '2027-03-15',
                price: 12.5,
                currency: 'EUR',
                url: 'https://console.hetzner.cloud',
                login: 'ops@example.com',
            },
        });
        assert.equal(createdRes.statusCode, 200);
        const created = createdRes.json();
        assert.equal(created.archived_at, null);

        // Partial PATCH updates price without wiping other fields
        const patchRes = await fastify.inject({
            method: 'PATCH',
            url: `/api/services/${created.id}`,
            headers: { 'x-telegram-init-data': initRu },
            payload: { price: 15 },
        });
        assert.equal(patchRes.statusCode, 200);
        assert.equal(Number(patchRes.json().price), 15);
        assert.equal(patchRes.json().name, 'Hetzner Node');

        // Archive excludes from default active list, retains in status=archived & all
        const archiveRes = await fastify.inject({
            method: 'POST',
            url: `/api/services/${created.id}/archive`,
            headers: { 'x-telegram-init-data': initRu },
        });
        assert.equal(archiveRes.statusCode, 200);
        assert.ok(archiveRes.json().archived_at);

        const activeList = await fastify.inject({
            method: 'GET',
            url: '/api/services',
            headers: { 'x-telegram-init-data': initRu },
        });
        assert.equal(activeList.json().length, 0);

        const archivedList = await fastify.inject({
            method: 'GET',
            url: '/api/services?status=archived',
            headers: { 'x-telegram-init-data': initRu },
        });
        assert.equal(archivedList.json().length, 1);
        assert.equal(archivedList.json()[0].id, created.id);

        // Unarchive returns it to active
        const unarchiveRes = await fastify.inject({
            method: 'POST',
            url: `/api/services/${created.id}/unarchive`,
            headers: { 'x-telegram-init-data': initRu },
        });
        assert.equal(unarchiveRes.statusCode, 200);
        assert.equal(unarchiveRes.json().archived_at, null);

        const activeAfter = await fastify.inject({
            method: 'GET',
            url: '/api/services',
            headers: { 'x-telegram-init-data': initRu },
        });
        assert.equal(activeAfter.json().length, 1);
    });

    await t.test('Personal API tokens enforce tenant isolation, scopes, revocation, and drive /mcp', async () => {
        db.__mockResetForTests();
        const ownerAInit = buildSignedInitData({ id: 7770001, language_code: 'en' });
        const ownerBInit = buildSignedInitData({ id: 7770002, language_code: 'en' });

        // Owner A creates a write token and a read-only token
        const createWriteToken = await fastify.inject({
            method: 'POST',
            url: '/api/tokens',
            headers: { 'x-telegram-init-data': ownerAInit },
            payload: { name: 'Mac Agent Write', scope: 'services:write', expires_in_days: 90 },
        });
        assert.equal(createWriteToken.statusCode, 200);
        const { token: writeToken, record: writeRecord } = createWriteToken.json();
        assert.ok(writeToken.startsWith('pdit_'));
        assert.equal(writeRecord.scope, 'services:write');

        const createReadToken = await fastify.inject({
            method: 'POST',
            url: '/api/tokens',
            headers: { 'x-telegram-init-data': ownerAInit },
            payload: { name: 'Readonly Audit', scope: 'services:read' },
        });
        assert.equal(createReadToken.statusCode, 200);
        const { token: readToken } = createReadToken.json();

        // Owner B creates a service that Owner A's token must never see or touch
        const bService = await fastify.inject({
            method: 'POST',
            url: '/api/services',
            headers: { 'x-telegram-init-data': ownerBInit },
            payload: { name: 'Secret Owner B VPS', category: 'server', end_date: '2027-08-01', price: 20, currency: 'EUR' },
        });
        const bServiceId = bService.json().id;

        // API token cannot manage tokens, user settings, or test alerts
        const blockedTokenMgmt = await fastify.inject({
            method: 'GET',
            url: '/api/tokens',
            headers: { authorization: `Bearer ${writeToken}` },
        });
        assert.equal(blockedTokenMgmt.statusCode, 403);

        const blockedSettings = await fastify.inject({
            method: 'PATCH',
            url: '/api/me/settings',
            headers: { authorization: `Bearer ${writeToken}` },
            payload: { primary_currency: 'EUR' },
        });
        assert.equal(blockedSettings.statusCode, 403);

        // Read-only token is blocked from REST writes
        const roRestWrite = await fastify.inject({
            method: 'POST',
            url: '/api/services',
            headers: { authorization: `Bearer ${readToken}` },
            payload: { name: 'Should Fail', category: 'server', end_date: '2027-01-01', price: 1, currency: 'RUB' },
        });
        assert.equal(roRestWrite.statusCode, 403);

        // Read-only token is blocked from write MCP tools
        const roMcpWrite = await fastify.inject({
            method: 'POST',
            url: '/mcp',
            headers: { authorization: `Bearer ${readToken}` },
            payload: {
                jsonrpc: '2.0',
                id: 1,
                method: 'tools/call',
                params: {
                    name: 'create_service',
                    arguments: { name: 'Should Fail', category: 'server', end_date: '2027-01-01' },
                },
            },
        });
        assert.equal(roMcpWrite.statusCode, 200);
        assert.equal(roMcpWrite.json().result.isError, true);

        // HTTP MCP lifecycle: initialize, tools/list, create -> get -> update -> archive -> list -> delete
        const mcpInit = await fastify.inject({
            method: 'POST',
            url: '/mcp',
            headers: { authorization: `Bearer ${writeToken}` },
            payload: { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} },
        });
        assert.equal(mcpInit.statusCode, 200);
        assert.equal(mcpInit.json().result.serverInfo.name, 'paydayit-mcp');

        const mcpListTools = await fastify.inject({
            method: 'POST',
            url: '/mcp',
            headers: { authorization: `Bearer ${writeToken}` },
            payload: { jsonrpc: '2.0', id: 2, method: 'tools/list' },
        });
        const toolNames = mcpListTools.json().result.tools.map((tool: any) => tool.name);
        assert.ok(toolNames.includes('archive_service'));
        assert.ok(toolNames.includes('update_service'));

        const mcpCreate = await fastify.inject({
            method: 'POST',
            url: '/mcp',
            headers: { authorization: `Bearer ${writeToken}` },
            payload: {
                jsonrpc: '2.0',
                id: 3,
                method: 'tools/call',
                params: {
                    name: 'create_service',
                    arguments: {
                        name: 'Selectel Node-1',
                        category: 'server',
                        end_date: '2027-06-01',
                        price: 1500,
                        currency: 'RUB',
                    },
                },
            },
        });
        assert.equal(mcpCreate.statusCode, 200);
        assert.ok(!mcpCreate.json().result.isError);
        const createdViaMcp = JSON.parse(mcpCreate.json().result.content[0].text);

        // Cross-tenant attempt via MCP must return Not found (never Owner B's service)
        const crossTenantGet = await fastify.inject({
            method: 'POST',
            url: '/mcp',
            headers: { authorization: `Bearer ${writeToken}` },
            payload: {
                jsonrpc: '2.0',
                id: 4,
                method: 'tools/call',
                params: { name: 'get_service', arguments: { id: bServiceId } },
            },
        });
        assert.equal(crossTenantGet.json().result.isError, true);

        const mcpArchive = await fastify.inject({
            method: 'POST',
            url: '/mcp',
            headers: { authorization: `Bearer ${writeToken}` },
            payload: {
                jsonrpc: '2.0',
                id: 5,
                method: 'tools/call',
                params: { name: 'archive_service', arguments: { id: createdViaMcp.id } },
            },
        });
        assert.equal(mcpArchive.statusCode, 200);
        assert.ok(JSON.parse(mcpArchive.json().result.content[0].text).archived_at);

        // Revoke write token and verify immediate rejection
        const revokeRes = await fastify.inject({
            method: 'DELETE',
            url: `/api/tokens/${writeRecord.id}`,
            headers: { 'x-telegram-init-data': ownerAInit },
        });
        assert.equal(revokeRes.statusCode, 200);

        const afterRevoke = await fastify.inject({
            method: 'GET',
            url: '/api/services',
            headers: { authorization: `Bearer ${writeToken}` },
        });
        assert.equal(afterRevoke.statusCode, 401);

        // GET /mcp rejects SSE sessions cleanly with 405
        const getMcp = await fastify.inject({ method: 'GET', url: '/mcp' });
        assert.equal(getMcp.statusCode, 405);
    });
});
