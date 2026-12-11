import { FastifyInstance, FastifyRequest } from 'fastify';
import { db, DbExecutor } from '../db';
import { Bot } from 'grammy';
import crypto from 'crypto';
import { z } from 'zod';
import { bulkLookupDomains, normalizeLookupDomain } from '../utils/rdap';
import { syncDomainBulkServices } from '../services/domain-bulk-sync';
import { getExchangeRates } from '../utils/currency';
import { trackEvent, getProjectStats } from '../utils/analytics';
import { generateApiToken, hashApiToken, TOKEN_PREFIX, TOKEN_SCOPES, TokenScope } from '../utils/tokens';
import {
    SERVICE_CATEGORIES,
    SUPPORTED_CURRENCIES,
    SUPPORTED_LANGUAGES,
    bulkIdsSchema,
    calendarDateSchema,
    serviceCreateSchema,
    servicePatchSchema,
    servicePutSchema,
    uuidSchema,
} from '../utils/validation';
import {
    archiveUserService,
    bulkArchiveUserServices,
    bulkDeleteUserServices,
    createUserService,
    deleteUserService,
    getUserServiceById,
    listUserServices,
    ServiceStatusFilter,
    unarchiveUserService,
    updateUserServicePatch,
    updateUserServicePut,
} from '../services/services-repo';
import { registerMcpRoute } from './mcp';

// Extend FastifyRequest to include authenticated user & RLS scope
declare module 'fastify' {
    interface FastifyRequest {
        user?: {
            id: string;
            telegram_id: number;
            language_code: string;
            primary_currency: string;
        };
        authMethod?: 'telegram' | 'api_token';
        tokenScope?: TokenScope;
        db?: DbExecutor;
        dbTransaction?: { commit: () => Promise<void>; rollback: () => Promise<void> };
    }
}

const MAX_TOKENS_PER_USER = 20;
const CURRENCIES_CACHE_TTL_MS = 5 * 60 * 1000;
const TEST_NOTIFY_COOLDOWN_MS = 10 * 1000;

let cachedRates: { data: Record<string, number>; expiresAt: number } | null = null;
const testNotifyCooldowns = new Map<string, number>();

function timingSafeStringEqual(a: string, b: string): boolean {
    const aBuf = Buffer.from(a, 'utf8');
    const bBuf = Buffer.from(b, 'utf8');
    if (aBuf.length !== bBuf.length) return false;
    return crypto.timingSafeEqual(aBuf, bBuf);
}

// Validate Telegram Web App initData
export const validateInitData = (initData: string, botToken: string) => {
    try {
        const urlParams = new URLSearchParams(initData);
        const hash = urlParams.get('hash');
        const authDateStr = urlParams.get('auth_date');

        if (!hash || !authDateStr || !/^[0-9a-f]{64}$/i.test(hash)) return false;

        const authDate = Number(authDateStr);
        if (!Number.isFinite(authDate) || authDate <= 0) return false;

        const now = Math.floor(Date.now() / 1000);
        if (now - authDate > 86400 || authDate > now + 300) {
            return false;
        }

        urlParams.delete('hash');
        urlParams.sort();

        let dataCheckString = '';
        for (const [key, value] of urlParams.entries()) {
            dataCheckString += `${key}=${value}\n`;
        }
        dataCheckString = dataCheckString.trim();

        const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
        const calculatedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

        const expectedBuf = Buffer.from(calculatedHash, 'hex');
        const providedBuf = Buffer.from(hash, 'hex');
        return expectedBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedBuf, providedBuf);
    } catch {
        return false;
    }
};

const parseInitData = (initData: string) => {
    const urlParams = new URLSearchParams(initData);
    const userStr = urlParams.get('user');
    if (!userStr) return null;
    return JSON.parse(userStr);
};

function extractBearerToken(authHeader?: string | string[]): string | null {
    if (typeof authHeader !== 'string') return null;
    const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    if (!match) return null;
    const token = match[1].trim();
    if (!token.startsWith(TOKEN_PREFIX) || token.length < 20 || token.length > 160) return null;
    return token;
}

export const registerApiRoutes = (fastify: FastifyInstance, bot: Bot) => {
    // Authorization Middleware
    fastify.addHook('preHandler', async (request, reply) => {
        const pathname = request.url.split('?')[0];
        if (pathname === '/api/health' || pathname === '/api/ready' || pathname === '/api/admin/stats') return;
        if (pathname === '/mcp' && (request.method === 'GET' || request.method === 'DELETE')) return;

        const bearerToken = extractBearerToken(request.headers.authorization);
        if (bearerToken) {
            const tokenHash = hashApiToken(bearerToken);
            const authRes = await db.querySystem('SELECT * FROM app_authenticate_api_token($1)', [tokenHash]);
            const tokenOwner = authRes.rows[0];
            if (!tokenOwner) {
                return reply.code(401).send({ error: 'Unauthorized: Invalid or revoked API token' });
            }

            const scoped = await db.beginScoped(Number(tokenOwner.telegram_id), tokenOwner.user_id);
            db.enterScope(scoped);
            request.db = scoped;
            request.dbTransaction = scoped;
            request.authMethod = 'api_token';
            request.tokenScope = tokenOwner.scope as TokenScope;
            request.user = {
                id: tokenOwner.user_id,
                telegram_id: tokenOwner.telegram_id,
                language_code: tokenOwner.language_code,
                primary_currency: tokenOwner.primary_currency,
            };

            if (
                pathname.startsWith('/api/tokens') ||
                pathname === '/api/me/settings' ||
                pathname === '/api/notifications/test'
            ) {
                return reply.code(403).send({ error: 'Forbidden: API tokens cannot manage credentials or alerts' });
            }

            const isWriteHttpMethod = request.method !== 'GET' && request.method !== 'HEAD';
            const isReadOnlyPostRoute = pathname === '/api/domains/lookup' || pathname === '/mcp';
            if (request.tokenScope === 'services:read' && isWriteHttpMethod && !isReadOnlyPostRoute) {
                return reply.code(403).send({ error: 'Forbidden: Read-only token cannot modify services' });
            }

            return;
        }

        const initData = request.headers['x-telegram-init-data'] as string;
        const botToken = process.env.TELEGRAM_BOT_TOKEN;

        let telegramId: number;
        let language = 'en';
        if (!initData || !botToken || !validateInitData(initData, botToken)) {
            if (process.env.NODE_ENV === 'development' && request.headers['x-dev-user-id']) {
                const devId = Number(request.headers['x-dev-user-id']);
                if (!Number.isSafeInteger(devId) || devId <= 0) {
                    return reply.code(403).send({ error: 'Unauthorized: Invalid dev user id' });
                }
                telegramId = devId;
            } else {
                return reply.code(403).send({ error: 'Unauthorized: Invalid initData' });
            }
        } else {
            const tgUser = parseInitData(initData);
            if (!tgUser?.id || !Number.isSafeInteger(Number(tgUser.id))) {
                return reply.code(403).send({ error: 'Unauthorized: Invalid user data' });
            }
            telegramId = Number(tgUser.id);
            language = tgUser.language_code || 'en';
        }

        const scoped = await db.beginScoped(telegramId);
        db.enterScope(scoped);
        request.dbTransaction = scoped;
        try {
            const userRes = await scoped.query('SELECT * FROM app_bootstrap_user($1, $2)', [telegramId, language]);
            if (!userRes.rows[0]) {
                await scoped.rollback();
                return reply.code(403).send({ error: 'Unauthorized: User unavailable' });
            }
            const authenticatedUser = userRes.rows[0] as FastifyRequest['user'];
            if (process.env.MOCK_DB !== 'true') {
                await scoped.query("SELECT set_config('app.current_user_id', $1, true)", [authenticatedUser!.id]);
            }
            request.user = authenticatedUser;
            request.authMethod = 'telegram';
            request.db = scoped;
        } catch (error) {
            await request.dbTransaction.rollback();
            throw error;
        }
    });

    fastify.addHook('onResponse', async (request) => {
        await request.dbTransaction?.commit();
        db.clearScope();
    });
    fastify.addHook('onError', async (request) => {
        await request.dbTransaction?.rollback();
        db.clearScope();
    });

    // GET /api/admin/stats - Internal project stats (x-admin-token only)
    fastify.get('/api/admin/stats', async (request, reply) => {
        const adminToken = process.env.ADMIN_STATS_TOKEN;
        const providedToken = request.headers['x-admin-token'];

        if (!adminToken || typeof providedToken !== 'string' || !timingSafeStringEqual(providedToken, adminToken)) {
            return reply.code(401).send({ error: 'Unauthorized' });
        }

        return await getProjectStats();
    });

    // GET /api/currencies - Get current exchange rates (5 min TTL cache)
    fastify.get('/api/currencies', async () => {
        const now = Date.now();
        if (cachedRates && cachedRates.expiresAt > now) {
            return cachedRates.data;
        }
        const rates = await getExchangeRates();
        cachedRates = { data: rates, expiresAt: now + CURRENCIES_CACHE_TTL_MS };
        return rates;
    });

    // GET /api/me - Get current user info
    fastify.get('/api/me', async (request, reply) => {
        if (!request.user) return reply.code(401).send({ error: 'Unauthorized' });
        if (request.authMethod === 'telegram') {
            await trackEvent(request.user.id, 'webapp_open');
        }
        return request.user;
    });

    // PATCH /api/me/settings - Update user settings
    fastify.patch('/api/me/settings', async (request, reply) => {
        if (!request.user) return reply.code(401).send({ error: 'Unauthorized' });

        const schema = z
            .object({
                primary_currency: z.enum(SUPPORTED_CURRENCIES).optional(),
                language_code: z.enum(SUPPORTED_LANGUAGES).optional(),
            })
            .refine((data) => Boolean(data.primary_currency || data.language_code), {
                message: 'At least one setting must be provided',
            });

        const parsed = schema.safeParse(request.body);
        if (!parsed.success) return reply.code(400).send({ error: 'Invalid settings' });

        const { primary_currency, language_code } = parsed.data;

        await request.db!.query(
            `
                UPDATE users
                SET primary_currency = COALESCE($1, primary_currency),
                    language_code = COALESCE($2, language_code),
                    updated_at = NOW()
                WHERE id = $3
            `,
            [primary_currency ?? null, language_code ?? null, request.user.id],
        );

        return { success: true };
    });

    // Personal API Tokens management (Telegram initData auth only)
    fastify.get('/api/tokens', async (request, reply) => {
        if (!request.user) return reply.code(401).send({ error: 'Unauthorized' });
        const res = await request.db!.query(
            `
                SELECT id, name, token_prefix, scope, expires_at, last_used_at, created_at
                FROM api_tokens
                WHERE user_id = $1 AND revoked_at IS NULL
                ORDER BY created_at DESC
            `,
            [request.user.id],
        );
        return res.rows;
    });

    fastify.post('/api/tokens', async (request, reply) => {
        if (!request.user) return reply.code(401).send({ error: 'Unauthorized' });
        const schema = z.object({
            name: z.string().trim().min(1).max(80),
            scope: z.enum(TOKEN_SCOPES).optional().default('services:write'),
            expires_in_days: z.number().int().min(1).max(3650).nullable().optional(),
        });

        const parsed = schema.safeParse(request.body);
        if (!parsed.success) {
            return reply.code(400).send({ error: 'Invalid token parameters' });
        }

        const countRes = await request.db!.query(
            'SELECT count(*)::int AS active_count FROM api_tokens WHERE user_id = $1 AND revoked_at IS NULL',
            [request.user.id],
        );
        if ((countRes.rows[0]?.active_count ?? 0) >= MAX_TOKENS_PER_USER) {
            return reply.code(400).send({ error: `Maximum ${MAX_TOKENS_PER_USER} active API tokens reached` });
        }

        const { rawToken, tokenPrefix, tokenHash } = generateApiToken();
        const expiresAt =
            typeof parsed.data.expires_in_days === 'number'
                ? new Date(Date.now() + parsed.data.expires_in_days * 86_400_000)
                : null;

        const insertRes = await request.db!.query(
            `
                INSERT INTO api_tokens (user_id, name, token_prefix, token_hash, scope, expires_at)
                VALUES ($1, $2, $3, $4, $5, $6)
                RETURNING id, name, token_prefix, scope, expires_at, last_used_at, created_at
            `,
            [request.user.id, parsed.data.name, tokenPrefix, tokenHash, parsed.data.scope, expiresAt],
        );

        await trackEvent(request.user.id, 'api_token_create', { scope: parsed.data.scope });

        return {
            token: rawToken,
            record: insertRes.rows[0],
        };
    });

    fastify.delete('/api/tokens/:id', async (request, reply) => {
        if (!request.user) return reply.code(401).send({ error: 'Unauthorized' });
        const idParsed = uuidSchema.safeParse((request.params as { id?: string }).id);
        if (!idParsed.success) return reply.code(400).send({ error: 'Invalid token ID' });

        const res = await request.db!.query(
            `
                UPDATE api_tokens
                SET revoked_at = NOW()
                WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL
                RETURNING id
            `,
            [idParsed.data, request.user.id],
        );
        if ((res.rowCount ?? res.rows.length) === 0) {
            return reply.code(404).send({ error: 'Token not found' });
        }

        await trackEvent(request.user.id, 'api_token_revoke', { id: idParsed.data });
        return { success: true };
    });

    // GET /api/services - List user services (active by default, supports include_archived / status / search / category)
    fastify.get('/api/services', async (request, reply) => {
        if (!request.user) return reply.code(401).send({ error: 'Unauthorized' });

        const querySchema = z.object({
            status: z.enum(['active', 'archived', 'all']).optional(),
            include_archived: z.enum(['true', 'false']).optional(),
            category: z.enum(SERVICE_CATEGORIES).optional(),
            search: z.string().trim().max(120).optional(),
            expiring_days: z.coerce.number().int().min(-3650).max(3650).optional(),
        });

        const parsedQuery = querySchema.safeParse(request.query ?? {});
        if (!parsedQuery.success) {
            return reply.code(400).send({ error: 'Invalid query parameters' });
        }

        const status: ServiceStatusFilter =
            parsedQuery.data.status ||
            (parsedQuery.data.include_archived === 'true' ? 'all' : 'active');

        try {
            return await listUserServices(request.db!, request.user.id, {
                status,
                category: parsedQuery.data.category,
                search: parsedQuery.data.search,
                expiringWithinDays: parsedQuery.data.expiring_days,
            });
        } catch (err) {
            fastify.log.error(err);
            return reply.code(500).send({ error: 'Database error' });
        }
    });

    // GET /api/services/:id - Get single service
    fastify.get('/api/services/:id', async (request, reply) => {
        if (!request.user) return reply.code(401).send({ error: 'Unauthorized' });
        const idParsed = uuidSchema.safeParse((request.params as { id?: string }).id);
        if (!idParsed.success) return reply.code(400).send({ error: 'Invalid service ID' });

        const service = await getUserServiceById(request.db!, request.user.id, idParsed.data);
        if (!service) return reply.code(404).send({ error: 'Service not found' });
        return service;
    });

    // POST /api/services - Add service
    fastify.post('/api/services', async (request, reply) => {
        if (!request.user) return reply.code(401).send({ error: 'Unauthorized' });

        const parsed = serviceCreateSchema.safeParse(request.body);
        if (!parsed.success) {
            return reply.code(400).send({ error: 'Validation failed', details: parsed.error.format() });
        }

        const created = await createUserService(request.db!, request.user.id, parsed.data);
        await trackEvent(request.user.id, 'service_add', { category: parsed.data.category });
        return created;
    });

    // POST /api/services/bulk - Add multiple services
    fastify.post('/api/services/bulk', async (request, reply) => {
        if (!request.user) return reply.code(401).send({ error: 'Unauthorized' });

        const bulkSchema = z.object({
            services: z.array(serviceCreateSchema).min(1).max(20),
        });

        const parsed = bulkSchema.safeParse(request.body);
        if (!parsed.success) return reply.code(400).send({ error: 'Validation failed' });

        try {
            const isDomainBulk = parsed.data.services.every((service) => service.category === 'domain');

            if (isDomainBulk) {
                const results = await syncDomainBulkServices(
                    request.user.id,
                    parsed.data.services.map((service) => ({
                        name: service.name,
                        end_date: service.end_date,
                        url: service.url || null,
                        login: service.login || null,
                        price: service.price,
                        currency: service.currency,
                    })),
                    request.db,
                );

                await trackEvent(request.user.id, 'service_bulk_add', {
                    created: results.created,
                    updated: results.updated,
                    unchanged: results.unchanged,
                });

                return results;
            }

            const insertedRows: any[] = [];
            for (const service of parsed.data.services) {
                const created = await createUserService(request.db!, request.user.id, service);
                if (created) insertedRows.push(created);
            }

            await trackEvent(request.user.id, 'service_bulk_add', {
                created: insertedRows.length,
                updated: 0,
                unchanged: 0,
            });

            return insertedRows;
        } catch (err) {
            fastify.log.error(err);
            return reply.code(500).send({ error: 'Bulk insert failed' });
        }
    });

    // POST /api/services/bulk-archive
    fastify.post('/api/services/bulk-archive', async (request, reply) => {
        if (!request.user) return reply.code(401).send({ error: 'Unauthorized' });
        const parsed = bulkIdsSchema.safeParse(request.body);
        if (!parsed.success) return reply.code(400).send({ error: 'Invalid IDs list' });
        try {
            const count = await bulkArchiveUserServices(request.db!, request.user.id, parsed.data.ids);
            await trackEvent(request.user.id, 'service_bulk_archive', { count });
            return { success: true, archived: count };
        } catch (err) {
            fastify.log.error(err);
            return reply.code(500).send({ error: 'Bulk archive failed' });
        }
    });

    // POST /api/services/bulk-delete
    fastify.post('/api/services/bulk-delete', async (request, reply) => {
        if (!request.user) return reply.code(401).send({ error: 'Unauthorized' });
        const parsed = bulkIdsSchema.safeParse(request.body);
        if (!parsed.success) return reply.code(400).send({ error: 'Invalid IDs list' });
        try {
            await bulkDeleteUserServices(request.db!, request.user.id, parsed.data.ids);
            return { success: true };
        } catch (err) {
            fastify.log.error(err);
            return reply.code(500).send({ error: 'Bulk delete failed' });
        }
    });

    // PUT /api/services/:id - Full service edit
    fastify.put('/api/services/:id', async (request, reply) => {
        if (!request.user) return reply.code(401).send({ error: 'Unauthorized' });
        const idParsed = uuidSchema.safeParse((request.params as { id?: string }).id);
        if (!idParsed.success) return reply.code(400).send({ error: 'Invalid service ID' });

        const parsed = servicePutSchema.safeParse(request.body);
        if (!parsed.success) {
            return reply.code(400).send({ error: 'Validation failed', details: parsed.error.format() });
        }

        try {
            const updated = await updateUserServicePut(request.db!, request.user.id, idParsed.data, parsed.data);
            if (!updated) return reply.code(404).send({ error: 'Service not found' });
            return updated;
        } catch (err) {
            fastify.log.error(err);
            return reply.code(500).send({ error: 'Failed to update' });
        }
    });

    // PATCH /api/services/:id - Partial service edit
    fastify.patch('/api/services/:id', async (request, reply) => {
        if (!request.user) return reply.code(401).send({ error: 'Unauthorized' });
        const idParsed = uuidSchema.safeParse((request.params as { id?: string }).id);
        if (!idParsed.success) return reply.code(400).send({ error: 'Invalid service ID' });

        const parsed = servicePatchSchema.safeParse(request.body);
        if (!parsed.success) {
            return reply.code(400).send({ error: 'Validation failed', details: parsed.error.format() });
        }

        try {
            const updated = await updateUserServicePatch(request.db!, request.user.id, idParsed.data, parsed.data);
            if (!updated) return reply.code(404).send({ error: 'Service not found' });
            return updated;
        } catch (err) {
            fastify.log.error(err);
            return reply.code(500).send({ error: 'Failed to update' });
        }
    });

    // POST /api/services/:id/archive & unarchive
    fastify.post('/api/services/:id/archive', async (request, reply) => {
        if (!request.user) return reply.code(401).send({ error: 'Unauthorized' });
        const idParsed = uuidSchema.safeParse((request.params as { id?: string }).id);
        if (!idParsed.success) return reply.code(400).send({ error: 'Invalid service ID' });

        const archived = await archiveUserService(request.db!, request.user.id, idParsed.data);
        if (!archived) return reply.code(404).send({ error: 'Service not found' });
        await trackEvent(request.user.id, 'service_archive', { id: idParsed.data });
        return archived;
    });

    fastify.post('/api/services/:id/unarchive', async (request, reply) => {
        if (!request.user) return reply.code(401).send({ error: 'Unauthorized' });
        const idParsed = uuidSchema.safeParse((request.params as { id?: string }).id);
        if (!idParsed.success) return reply.code(400).send({ error: 'Invalid service ID' });

        const restored = await unarchiveUserService(request.db!, request.user.id, idParsed.data);
        if (!restored) return reply.code(404).send({ error: 'Service not found' });
        await trackEvent(request.user.id, 'service_unarchive', { id: idParsed.data });
        return restored;
    });

    // POST /api/domains/lookup - Preview domain data
    fastify.post('/api/domains/lookup', async (request, reply) => {
        if (!request.user) return reply.code(401).send({ error: 'Unauthorized' });
        const schema = z.object({ domains: z.array(z.string().trim().min(3).max(253)).min(1).max(20) });
        const parsed = schema.safeParse(request.body);
        if (!parsed.success) return reply.code(400).send({ error: 'Invalid domains list' });

        const invalid = parsed.data.domains.filter((domain) => !normalizeLookupDomain(domain));
        if (invalid.length > 0) {
            return reply.code(400).send({ error: 'Invalid domain format in list' });
        }

        return await bulkLookupDomains(parsed.data.domains);
    });

    // DELETE /api/services/:id
    fastify.delete('/api/services/:id', async (request, reply) => {
        if (!request.user) return reply.code(401).send({ error: 'Unauthorized' });
        const idParsed = uuidSchema.safeParse((request.params as { id?: string }).id);
        if (!idParsed.success) return reply.code(400).send({ error: 'Invalid service ID' });

        try {
            const deleted = await deleteUserService(request.db!, request.user.id, idParsed.data);
            if (!deleted) return reply.code(404).send({ error: 'Not found' });
            await trackEvent(request.user.id, 'service_delete', { id: idParsed.data });
            return { success: true };
        } catch (err) {
            fastify.log.error(err);
            return reply.code(500).send({ error: 'Failed to delete' });
        }
    });

    // POST /api/notifications/test
    fastify.post('/api/notifications/test', async (request, reply) => {
        if (!request.user) return reply.code(401).send({ error: 'Unauthorized' });

        const now = Date.now();
        const lastSent = testNotifyCooldowns.get(request.user.id) ?? 0;
        if (now - lastSent < TEST_NOTIFY_COOLDOWN_MS) {
            return reply.code(429).send({ error: 'Please wait a few seconds before sending another test alert' });
        }

        const schema = z.object({
            message: z.string().trim().min(1).max(1000).optional(),
        });
        const parsed = schema.safeParse(request.body ?? {});
        if (!parsed.success) return reply.code(400).send({ error: 'Invalid message payload' });

        testNotifyCooldowns.set(request.user.id, now);
        try {
            await bot.api.sendMessage(request.user.telegram_id, parsed.data.message || 'Test');
            return { success: true };
        } catch (err) {
            fastify.log.error(err);
            return reply.code(500).send({ error: 'Failed to send Telegram message' });
        }
    });

    // Stateless Streamable HTTP MCP endpoint (/mcp)
    registerMcpRoute(fastify);
};

export { calendarDateSchema };
