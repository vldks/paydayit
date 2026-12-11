#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { PayDayItClient, SERVICE_CATEGORIES, SUPPORTED_CURRENCIES } from './client.js';

const DEFAULT_API_URL = 'http://localhost:4005';

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD');

export function createPayDayItMcpServer(client: PayDayItClient) {
    const server = new McpServer({
        name: 'paydayit-mcp',
        version: '1.0.0',
    });

    const wrap = async (fn: () => Promise<unknown>) => {
        try {
            const data = await fn();
            return {
                content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }],
            };
        } catch (err: any) {
            return {
                isError: true,
                content: [{ type: 'text' as const, text: err?.message || 'Operation failed' }],
            };
        }
    };

    server.registerTool(
        'list_services',
        {
            description: 'List tracked infrastructure services for the authenticated user (active by default).',
            inputSchema: {
                status: z.enum(['active', 'archived', 'all']).optional().default('active'),
                category: z.enum(SERVICE_CATEGORIES).optional(),
                search: z.string().max(120).optional(),
                expiring_within_days: z.number().int().min(-3650).max(3650).optional(),
            },
            annotations: { readOnlyHint: true },
        },
        (args) => wrap(() => client.listServices(args)),
    );

    server.registerTool(
        'get_service',
        {
            description: 'Get details of a single service by UUID.',
            inputSchema: {
                id: z.string().uuid(),
            },
            annotations: { readOnlyHint: true },
        },
        ({ id }) => wrap(() => client.getService(id)),
    );

    server.registerTool(
        'get_account_summary',
        {
            description: 'Get user profile, currency, exchange rates, and active/archived service counts.',
            inputSchema: {},
            annotations: { readOnlyHint: true },
        },
        () => wrap(() => client.getAccountSummary()),
    );

    server.registerTool(
        'create_service',
        {
            description: 'Create a new tracked service (server, domain, SaaS, AI, SSL, hosting, VPN, or other).',
            inputSchema: {
                name: z.string().trim().min(1).max(255),
                category: z.enum(SERVICE_CATEGORIES).optional().default('other'),
                end_date: dateString,
                price: z.number().finite().min(0).optional().default(0),
                currency: z.enum(SUPPORTED_CURRENCIES).optional().default('RUB'),
                url: z.string().trim().max(2000).nullable().optional(),
                login: z.string().trim().max(255).nullable().optional(),
            },
        },
        (args) => wrap(() => client.createService(args)),
    );

    server.registerTool(
        'update_service',
        {
            description: 'Partially update an existing service by UUID. Only provided fields are updated.',
            inputSchema: {
                id: z.string().uuid(),
                name: z.string().trim().min(1).max(255).optional(),
                category: z.enum(SERVICE_CATEGORIES).optional(),
                end_date: dateString.optional(),
                price: z.number().finite().min(0).optional(),
                currency: z.enum(SUPPORTED_CURRENCIES).optional(),
                url: z.string().trim().max(2000).nullable().optional(),
                login: z.string().trim().max(255).nullable().optional(),
            },
        },
        ({ id, ...patch }) => wrap(() => client.updateService(id, patch)),
    );

    server.registerTool(
        'archive_service',
        {
            description: 'Archive a service so it stays in history but is excluded from upcoming payments and reminders.',
            inputSchema: {
                id: z.string().uuid(),
            },
        },
        ({ id }) => wrap(() => client.archiveService(id)),
    );

    server.registerTool(
        'unarchive_service',
        {
            description: 'Restore an archived service back to active tracking.',
            inputSchema: {
                id: z.string().uuid(),
            },
        },
        ({ id }) => wrap(() => client.unarchiveService(id)),
    );

    server.registerTool(
        'delete_service',
        {
            description: 'Permanently delete a service by UUID. Prefer archive_service unless permanent deletion is requested.',
            inputSchema: {
                id: z.string().uuid(),
            },
            annotations: { destructiveHint: true },
        },
        ({ id }) => wrap(() => client.deleteService(id)),
    );

    server.registerTool(
        'lookup_domains',
        {
            description: 'Preview expiration dates and registrars for up to 20 domains via RDAP/WHOIS.',
            inputSchema: {
                domains: z.array(z.string().trim().min(3).max(253)).min(1).max(20),
            },
            annotations: { readOnlyHint: true },
        },
        ({ domains }) => wrap(() => client.lookupDomains(domains)),
    );

    server.registerTool(
        'bulk_sync_domains',
        {
            description: 'Create or update active domain services in bulk.',
            inputSchema: {
                domains: z
                    .array(
                        z.object({
                            name: z.string().trim().min(3).max(253),
                            end_date: dateString,
                            url: z.string().trim().max(2000).nullable().optional(),
                            login: z.string().trim().max(255).nullable().optional(),
                            price: z.number().finite().min(0).optional().default(0),
                            currency: z.enum(SUPPORTED_CURRENCIES).optional().default('RUB'),
                        }),
                    )
                    .min(1)
                    .max(20),
            },
        },
        ({ domains }) => wrap(() => client.bulkSyncDomains(domains)),
    );

    return server;
}

async function main() {
    const token = process.env.PAYDAYIT_API_TOKEN?.trim() || '';
    if (!token) {
        console.error('Missing PAYDAYIT_API_TOKEN environment variable.');
        process.exit(1);
    }
    const apiUrl = process.env.PAYDAYIT_API_URL?.trim() || DEFAULT_API_URL;
    const client = new PayDayItClient({ apiUrl, token });
    const server = createPayDayItMcpServer(client);
    const transport = new StdioServerTransport();
    await server.connect(transport);
}

main().catch((err) => {
    console.error('Failed to start paydayit-mcp:', err?.message || err);
    process.exit(1);
});
