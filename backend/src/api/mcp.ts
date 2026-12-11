import { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
    archiveUserService,
    createUserService,
    deleteUserService,
    getUserServiceById,
    listUserServices,
    unarchiveUserService,
    updateUserServicePatch,
} from '../services/services-repo';
import { syncDomainBulkServices } from '../services/domain-bulk-sync';
import { getExchangeRates } from '../utils/currency';
import { bulkLookupDomains, normalizeLookupDomain } from '../utils/rdap';
import { trackEvent } from '../utils/analytics';
import {
    SERVICE_CATEGORIES,
    SUPPORTED_CURRENCIES,
    calendarDateSchema,
    serviceCreateSchema,
    servicePatchSchema,
    uuidSchema,
} from '../utils/validation';

interface JsonRpcRequest {
    jsonrpc?: string;
    id?: string | number | null;
    method?: string;
    params?: any;
}

interface McpToolDefinition {
    name: string;
    description: string;
    readOnly: boolean;
    destructive?: boolean;
    inputSchema: Record<string, any>;
    execute: (request: FastifyRequest, args: unknown) => Promise<any>;
}

const listArgsSchema = z.object({
    status: z.enum(['active', 'archived', 'all']).optional().default('active'),
    category: z.enum(SERVICE_CATEGORIES).optional(),
    search: z.string().trim().max(120).optional(),
    expiring_within_days: z.number().int().min(-3650).max(3650).optional(),
});

const idArgSchema = z.object({ id: uuidSchema });
const updateArgsSchema = servicePatchSchema.and(z.object({ id: uuidSchema }));
const lookupArgsSchema = z.object({
    domains: z.array(z.string().trim().min(3).max(253)).min(1).max(20),
});
const bulkDomainsArgsSchema = z.object({
    domains: z
        .array(
            z.object({
                name: z.string().trim().min(3).max(253),
                end_date: calendarDateSchema,
                url: z.string().trim().max(2000).nullable().optional(),
                login: z.string().trim().max(255).nullable().optional(),
                price: z.number().finite().min(0).optional().default(0),
                currency: z.enum(SUPPORTED_CURRENCIES).optional().default('RUB'),
            }),
        )
        .min(1)
        .max(20),
});

const TOOLS: McpToolDefinition[] = [
    {
        name: 'list_services',
        description:
            'List tracked infrastructure services (servers, domains, SaaS, SSL, VPN, AI) for the authenticated user. By default returns active (non-archived) services sorted by end_date.',
        readOnly: true,
        inputSchema: {
            type: 'object',
            properties: {
                status: { type: 'string', enum: ['active', 'archived', 'all'], default: 'active' },
                category: { type: 'string', enum: [...SERVICE_CATEGORIES] },
                search: { type: 'string', description: 'Case-insensitive substring match against name or url' },
                expiring_within_days: { type: 'integer', description: 'Only return services expiring within N days (or overdue)' },
            },
        },
        execute: async (request, rawArgs) => {
            const args = listArgsSchema.parse(rawArgs ?? {});
            return await listUserServices(request.db!, request.user!.id, {
                status: args.status,
                category: args.category,
                search: args.search,
                expiringWithinDays: args.expiring_within_days,
            });
        },
    },
    {
        name: 'get_service',
        description: 'Get full details of a single service by UUID.',
        readOnly: true,
        inputSchema: {
            type: 'object',
            required: ['id'],
            properties: {
                id: { type: 'string', format: 'uuid' },
            },
        },
        execute: async (request, rawArgs) => {
            const { id } = idArgSchema.parse(rawArgs);
            const row = await getUserServiceById(request.db!, request.user!.id, id);
            if (!row) throw new Error('Service not found');
            return row;
        },
    },
    {
        name: 'get_account_summary',
        description: 'Get the authenticated user settings, primary currency, exchange rates, and active/archived service counts.',
        readOnly: true,
        inputSchema: { type: 'object', properties: {} },
        execute: async (request) => {
            const [allServices, rates] = await Promise.all([
                listUserServices(request.db!, request.user!.id, { status: 'all' }),
                getExchangeRates(),
            ]);
            const active = allServices.filter((s) => !s.archived_at);
            const archived = allServices.filter((s) => Boolean(s.archived_at));
            const monthlyTotal = active.reduce((sum, s) => sum + (Number(s.converted_price) || 0), 0);
            return {
                user: {
                    id: request.user!.id,
                    telegram_id: request.user!.telegram_id,
                    language_code: request.user!.language_code,
                    primary_currency: request.user!.primary_currency,
                },
                active_count: active.length,
                archived_count: archived.length,
                monthly_total_converted: Math.round(monthlyTotal * 100) / 100,
                exchange_rates_usd: rates,
            };
        },
    },
    {
        name: 'create_service',
        description: 'Create a new tracked service (server/VPS, domain, SaaS, AI, SSL, hosting, VPN, or other).',
        readOnly: false,
        inputSchema: {
            type: 'object',
            required: ['name', 'end_date'],
            properties: {
                name: { type: 'string', minLength: 1, maxLength: 255 },
                category: { type: 'string', enum: [...SERVICE_CATEGORIES], default: 'other' },
                end_date: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'YYYY-MM-DD' },
                price: { type: 'number', minimum: 0, default: 0 },
                currency: { type: 'string', enum: [...SUPPORTED_CURRENCIES], default: 'RUB' },
                url: { type: ['string', 'null'], maxLength: 2000, description: 'Control panel URL or provider/registrar name' },
                login: { type: ['string', 'null'], maxLength: 255 },
            },
        },
        execute: async (request, rawArgs) => {
            const data = serviceCreateSchema.parse(rawArgs);
            const created = await createUserService(request.db!, request.user!.id, data);
            await trackEvent(request.user!.id, 'mcp_service_add', { category: data.category });
            return created;
        },
    },
    {
        name: 'update_service',
        description: 'Partially update an existing service by UUID. Only specified fields are modified.',
        readOnly: false,
        inputSchema: {
            type: 'object',
            required: ['id'],
            properties: {
                id: { type: 'string', format: 'uuid' },
                name: { type: 'string', minLength: 1, maxLength: 255 },
                category: { type: 'string', enum: [...SERVICE_CATEGORIES] },
                end_date: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'YYYY-MM-DD' },
                price: { type: 'number', minimum: 0 },
                currency: { type: 'string', enum: [...SUPPORTED_CURRENCIES] },
                url: { type: ['string', 'null'], maxLength: 2000 },
                login: { type: ['string', 'null'], maxLength: 255 },
            },
        },
        execute: async (request, rawArgs) => {
            const parsed = updateArgsSchema.parse(rawArgs);
            const { id, ...patch } = parsed;
            const updated = await updateUserServicePatch(request.db!, request.user!.id, id, patch);
            if (!updated) throw new Error('Service not found');
            await trackEvent(request.user!.id, 'mcp_service_update', { id });
            return updated;
        },
    },
    {
        name: 'archive_service',
        description: 'Move a service to the archive. Archived services remain in history and are hidden from upcoming payments and notifications.',
        readOnly: false,
        inputSchema: {
            type: 'object',
            required: ['id'],
            properties: {
                id: { type: 'string', format: 'uuid' },
            },
        },
        execute: async (request, rawArgs) => {
            const { id } = idArgSchema.parse(rawArgs);
            const archived = await archiveUserService(request.db!, request.user!.id, id);
            if (!archived) throw new Error('Service not found');
            await trackEvent(request.user!.id, 'mcp_service_archive', { id });
            return archived;
        },
    },
    {
        name: 'unarchive_service',
        description: 'Restore an archived service back to active tracking and reminders.',
        readOnly: false,
        inputSchema: {
            type: 'object',
            required: ['id'],
            properties: {
                id: { type: 'string', format: 'uuid' },
            },
        },
        execute: async (request, rawArgs) => {
            const { id } = idArgSchema.parse(rawArgs);
            const restored = await unarchiveUserService(request.db!, request.user!.id, id);
            if (!restored) throw new Error('Service not found');
            await trackEvent(request.user!.id, 'mcp_service_unarchive', { id });
            return restored;
        },
    },
    {
        name: 'delete_service',
        description: 'Permanently delete a service by UUID. Prefer archive_service unless permanent removal is intended.',
        readOnly: false,
        destructive: true,
        inputSchema: {
            type: 'object',
            required: ['id'],
            properties: {
                id: { type: 'string', format: 'uuid' },
            },
        },
        execute: async (request, rawArgs) => {
            const { id } = idArgSchema.parse(rawArgs);
            const deleted = await deleteUserService(request.db!, request.user!.id, id);
            if (!deleted) throw new Error('Service not found');
            await trackEvent(request.user!.id, 'mcp_service_delete', { id });
            return { success: true, id };
        },
    },
    {
        name: 'lookup_domains',
        description: 'Query RDAP/WHOIS for expiration dates and registrars for up to 20 domains.',
        readOnly: true,
        inputSchema: {
            type: 'object',
            required: ['domains'],
            properties: {
                domains: {
                    type: 'array',
                    items: { type: 'string' },
                    minItems: 1,
                    maxItems: 20,
                },
            },
        },
        execute: async (_request, rawArgs) => {
            const { domains } = lookupArgsSchema.parse(rawArgs);
            const invalid = domains.filter((d) => !normalizeLookupDomain(d));
            if (invalid.length > 0) throw new Error(`Invalid domain format: ${invalid.join(', ')}`);
            return await bulkLookupDomains(domains);
        },
    },
    {
        name: 'bulk_sync_domains',
        description: 'Create or update end_date for up to 20 active domain services in one transactional operation.',
        readOnly: false,
        inputSchema: {
            type: 'object',
            required: ['domains'],
            properties: {
                domains: {
                    type: 'array',
                    minItems: 1,
                    maxItems: 20,
                    items: {
                        type: 'object',
                        required: ['name', 'end_date'],
                        properties: {
                            name: { type: 'string' },
                            end_date: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
                            url: { type: ['string', 'null'] },
                            login: { type: ['string', 'null'] },
                            price: { type: 'number', minimum: 0 },
                            currency: { type: 'string', enum: [...SUPPORTED_CURRENCIES] },
                        },
                    },
                },
            },
        },
        execute: async (request, rawArgs) => {
            const { domains } = bulkDomainsArgsSchema.parse(rawArgs);
            const results = await syncDomainBulkServices(request.user!.id, domains, request.db);
            await trackEvent(request.user!.id, 'mcp_service_bulk_sync', {
                created: results.created,
                updated: results.updated,
                unchanged: results.unchanged,
            });
            return results;
        },
    },
];

const TOOL_MAP = new Map(TOOLS.map((tool) => [tool.name, tool]));

function rpcResult(id: string | number | null | undefined, result: unknown) {
    return { jsonrpc: '2.0', id: id ?? null, result };
}

function rpcError(id: string | number | null | undefined, code: number, message: string) {
    return { jsonrpc: '2.0', id: id ?? null, error: { code, message } };
}

export function registerMcpRoute(fastify: FastifyInstance) {
    fastify.post('/mcp', async (request, reply) => {
        if (!request.user || !request.db) {
            return reply.code(401).send({ error: 'Unauthorized' });
        }

        const payload = request.body as JsonRpcRequest | JsonRpcRequest[] | null;
        if (!payload || typeof payload !== 'object') {
            return reply.code(400).send(rpcError(null, -32600, 'Invalid JSON-RPC request'));
        }

        const messages = Array.isArray(payload) ? payload : [payload];
        const responses: any[] = [];

        for (const msg of messages) {
            if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
                responses.push(rpcError(msg?.id, -32600, 'Invalid Request'));
                continue;
            }

            if (msg.method === 'notifications/initialized' || msg.method === 'notifications/cancelled') {
                continue;
            }

            if (msg.method === 'initialize') {
                responses.push(
                    rpcResult(msg.id, {
                        protocolVersion: '2025-03-26',
                        capabilities: { tools: {} },
                        serverInfo: { name: 'paydayit-mcp', version: '1.0.0' },
                    }),
                );
                continue;
            }

            if (msg.method === 'ping') {
                responses.push(rpcResult(msg.id, {}));
                continue;
            }

            if (msg.method === 'tools/list') {
                responses.push(
                    rpcResult(msg.id, {
                        tools: TOOLS.map((tool) => ({
                            name: tool.name,
                            description: tool.description,
                            inputSchema: tool.inputSchema,
                            annotations: {
                                readOnlyHint: tool.readOnly,
                                destructiveHint: Boolean(tool.destructive),
                            },
                        })),
                    }),
                );
                continue;
            }

            if (msg.method === 'tools/call') {
                const toolName = msg.params?.name;
                const tool = typeof toolName === 'string' ? TOOL_MAP.get(toolName) : undefined;
                if (!tool) {
                    responses.push(rpcError(msg.id, -32602, `Unknown tool: ${String(toolName)}`));
                    continue;
                }

                if (!tool.readOnly && request.tokenScope === 'services:read') {
                    responses.push(
                        rpcResult(msg.id, {
                            isError: true,
                            content: [{ type: 'text', text: 'Forbidden: token scope services:read cannot modify services' }],
                        }),
                    );
                    continue;
                }

                try {
                    const result = await tool.execute(request, msg.params?.arguments);
                    responses.push(
                        rpcResult(msg.id, {
                            content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
                            structuredContent: Array.isArray(result) ? { items: result } : result,
                        }),
                    );
                } catch (err: any) {
                    const message =
                        err instanceof z.ZodError
                            ? `Validation error: ${err.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`
                            : err?.message || 'Tool execution failed';
                    responses.push(
                        rpcResult(msg.id, {
                            isError: true,
                            content: [{ type: 'text', text: message }],
                        }),
                    );
                }
                continue;
            }

            responses.push(rpcError(msg.id, -32601, `Method not found: ${msg.method}`));
        }

        if (responses.length === 0) {
            return reply.code(202).send();
        }

        return Array.isArray(payload) ? responses : responses[0];
    });

    fastify.get('/mcp', async (_request, reply) => {
        return reply.code(405).header('Allow', 'POST').send({ error: 'Use POST /mcp for stateless Streamable HTTP MCP requests' });
    });

    fastify.delete('/mcp', async (_request, reply) => {
        return reply.code(405).header('Allow', 'POST').send({ error: 'Stateless MCP server does not use sessions' });
    });
}
