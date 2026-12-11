import { QueryResult } from 'pg';
import { shiftCalendarDate } from '../utils/validation';

// MOCK DB Implementation
interface MockData {
    users: any[];
    services: any[];
    api_tokens: any[];
    exchange_rates: Array<{ code: string; rate: number }>;
    analytics_events: any[];
    notification_deliveries: Array<{ service_id: string; alert_days: number; due_date: string }>;
}

const normalizeMockDomainName = (name: string) => name.trim().toLowerCase().replace(/\.$/, '');
let mockIdSequence = 100;
const nextMockId = (prefix: string) => `${prefix}-${Date.now()}-${++mockIdSequence}`;
const nextMockUuid = () => {
    mockIdSequence += 1;
    const tail = mockIdSequence.toString(16).padStart(12, '0');
    return `01900000-0000-7000-8000-${tail}`;
};

const mockData: MockData = {
    users: [
        {
            id: '01900000-0000-7000-8000-000000000001',
            telegram_id: '123456789',
            language_code: 'en',
            primary_currency: 'RUB',
            created_at: new Date(),
            updated_at: new Date(),
            last_active_at: new Date(),
        },
    ],
    services: [],
    api_tokens: [],
    exchange_rates: [
        { code: 'USD', rate: 1 },
        { code: 'RUB', rate: 92 },
        { code: 'EUR', rate: 0.92 },
        { code: 'GBP', rate: 0.79 },
        { code: 'TRY', rate: 34.5 },
        { code: 'KZT', rate: 480 },
        { code: 'BYN', rate: 3.25 },
        { code: 'AED', rate: 3.67 },
        { code: 'CNY', rate: 7.25 },
        { code: 'CHF', rate: 0.88 },
        { code: 'JPY', rate: 150 },
        { code: 'CAD', rate: 1.38 },
        { code: 'PLN', rate: 4.0 },
    ],
    analytics_events: [],
    notification_deliveries: [],
};

export const mockQuery = async (text: string, params?: any[]): Promise<QueryResult> => {
    const normalizedText = text.toLowerCase().trim();
    const compactText = normalizedText.replace(/\s+/g, ' ');

    if (
        normalizedText === 'begin' ||
        normalizedText === 'commit' ||
        normalizedText === 'rollback' ||
        compactText.startsWith('select set_config(')
    ) {
        return { rows: [], rowCount: 0, command: normalizedText.toUpperCase() as any, oid: 0, fields: [] };
    }

    if (normalizedText.includes('select 1') || normalizedText.includes('select now()')) {
        return { rows: [{ now: new Date() }], rowCount: 1, command: 'SELECT', oid: 0, fields: [] };
    }

    // Worker helpers
    if (compactText.includes('worker_due_services')) {
        const targetDate = params?.[0];
        const rows = mockData.services
            .filter((s) => s.end_date === targetDate && !s.archived_at)
            .map((s) => {
                const user = mockData.users.find((u) => u.id === s.user_id);
                return {
                    service_id: s.id,
                    telegram_id: user?.telegram_id,
                    name: s.name,
                    url: s.url,
                    login: s.login,
                    language_code: user?.language_code || 'en',
                    category: s.category,
                };
            });
        return { rows, rowCount: rows.length, command: 'SELECT', oid: 0, fields: [] };
    }

    if (compactText.includes('worker_reserve_delivery')) {
        const [service_id, alert_days, due_date] = params || [];
        const exists = mockData.notification_deliveries.some(
            (d) => d.service_id === service_id && d.alert_days === alert_days && d.due_date === due_date,
        );
        if (exists) return { rows: [{ reserved: null }], rowCount: 1, command: 'SELECT', oid: 0, fields: [] };
        mockData.notification_deliveries.push({ service_id, alert_days, due_date });
        return { rows: [{ reserved: true }], rowCount: 1, command: 'SELECT', oid: 0, fields: [] };
    }

    if (compactText.includes('worker_release_delivery')) {
        const [service_id, alert_days, due_date] = params || [];
        mockData.notification_deliveries = mockData.notification_deliveries.filter(
            (d) => !(d.service_id === service_id && d.alert_days === alert_days && d.due_date === due_date),
        );
        return { rows: [], rowCount: 0, command: 'SELECT', oid: 0, fields: [] };
    }

    if (compactText.includes('worker_user_language')) {
        const telegramId = params?.[0]?.toString();
        const user = mockData.users.find((u) => u.telegram_id.toString() === telegramId);
        return { rows: [{ lang: user?.language_code || null }], rowCount: 1, command: 'SELECT', oid: 0, fields: [] };
    }

    if (compactText.includes('worker_cleanup_old_records')) {
        return { rows: [], rowCount: 0, command: 'SELECT', oid: 0, fields: [] };
    }

    if (compactText.includes('app_project_stats')) {
        const activeCount = mockData.services.filter((s) => !s.archived_at).length;
        return {
            rows: [
                {
                    total_users: String(mockData.users.length),
                    new_users_24h: String(mockData.users.length),
                    active_users_24h: String(mockData.users.length),
                    total_assets: String(mockData.services.length),
                    active_assets: String(activeCount),
                    archived_assets: String(mockData.services.length - activeCount),
                    webapp_opens_24h: String(
                        mockData.analytics_events.filter((e) => e.event_name === 'webapp_open').length,
                    ),
                },
            ],
            rowCount: 1,
            command: 'SELECT',
            oid: 0,
            fields: [],
        };
    }

    // Token auth lookup
    if (compactText.includes('app_authenticate_api_token')) {
        const tokenHash = params?.[0];
        const token = mockData.api_tokens.find(
            (t) =>
                t.token_hash === tokenHash &&
                !t.revoked_at &&
                (!t.expires_at || new Date(t.expires_at).getTime() > Date.now()),
        );
        if (!token) return { rows: [], rowCount: 0, command: 'SELECT', oid: 0, fields: [] };
        const user = mockData.users.find((u) => u.id === token.user_id);
        if (!user) return { rows: [], rowCount: 0, command: 'SELECT', oid: 0, fields: [] };
        token.last_used_at = new Date();
        user.last_active_at = new Date();
        return {
            rows: [
                {
                    token_id: token.id,
                    user_id: user.id,
                    telegram_id: user.telegram_id,
                    language_code: user.language_code,
                    primary_currency: user.primary_currency,
                    scope: token.scope,
                },
            ],
            rowCount: 1,
            command: 'SELECT',
            oid: 0,
            fields: [],
        };
    }

    // Bootstrap user (preserves language_code once created)
    if (normalizedText.includes('app_bootstrap_user')) {
        const telegram_id = params?.[0];
        const language_code = params?.[1] === 'ru' ? 'ru' : 'en';
        const user = mockData.users.find((u) => u.telegram_id.toString() === telegram_id.toString());
        if (user) {
            user.last_active_at = new Date();
            user.updated_at = new Date();
            return { rows: [user], rowCount: 1, command: 'SELECT', oid: 0, fields: [] };
        }
        const newUser = {
            id: nextMockUuid(),
            telegram_id: String(telegram_id),
            language_code,
            primary_currency: 'RUB',
            created_at: new Date(),
            updated_at: new Date(),
            last_active_at: new Date(),
        };
        mockData.users.push(newUser);
        return { rows: [newUser], rowCount: 1, command: 'SELECT', oid: 0, fields: [] };
    }

    // Insert User (legacy test helper)
    if (normalizedText.includes('insert into users')) {
        const telegram_id = params?.[0];
        const existingUser = mockData.users.find((u) => u.telegram_id.toString() === telegram_id.toString());
        if (existingUser) {
            existingUser.language_code = params?.[1] || existingUser.language_code || 'en';
            existingUser.updated_at = new Date();
            return { rows: [existingUser], rowCount: 1, command: 'INSERT', oid: 0, fields: [] };
        }
        const newUser = {
            id: nextMockUuid(),
            telegram_id: String(telegram_id),
            language_code: params?.[1] || 'en',
            primary_currency: 'RUB',
            created_at: new Date(),
            updated_at: new Date(),
            last_active_at: new Date(),
        };
        mockData.users.push(newUser);
        return { rows: [newUser], rowCount: 1, command: 'INSERT', oid: 0, fields: [] };
    }

    // Update User Settings / Activity
    if (compactText.startsWith('update users set primary_currency')) {
        const [primary_currency, language_code, userId] = params || [];
        const user = mockData.users.find((u) => u.id === userId);
        if (user) {
            if (primary_currency) user.primary_currency = primary_currency;
            if (language_code) user.language_code = language_code;
            user.updated_at = new Date();
            return { rows: [user], rowCount: 1, command: 'UPDATE', oid: 0, fields: [] };
        }
        return { rows: [], rowCount: 0, command: 'UPDATE', oid: 0, fields: [] };
    }

    if (compactText.startsWith('update users set primary_currency = $1 where telegram_id')) {
        const [primary_currency, telegramId] = params || [];
        const user = mockData.users.find((u) => u.telegram_id.toString() === telegramId?.toString());
        if (user) {
            user.primary_currency = primary_currency;
            user.updated_at = new Date();
            return { rows: [user], rowCount: 1, command: 'UPDATE', oid: 0, fields: [] };
        }
        return { rows: [], rowCount: 0, command: 'UPDATE', oid: 0, fields: [] };
    }

    if (compactText.startsWith('update users set language_code = $1 where telegram_id')) {
        const [language_code, telegramId] = params || [];
        const user = mockData.users.find((u) => u.telegram_id.toString() === telegramId?.toString());
        if (user) {
            user.language_code = language_code;
            user.updated_at = new Date();
            return { rows: [user], rowCount: 1, command: 'UPDATE', oid: 0, fields: [] };
        }
        return { rows: [], rowCount: 0, command: 'UPDATE', oid: 0, fields: [] };
    }

    if (compactText.startsWith('update users set last_active_at')) {
        const userId = params?.[0];
        const user = mockData.users.find((u) => u.id === userId);
        if (user) user.last_active_at = new Date();
        return { rows: [], rowCount: user ? 1 : 0, command: 'UPDATE', oid: 0, fields: [] };
    }

    if (compactText.includes('select id from users where telegram_id')) {
        const telegram_id = params?.[0];
        const user = mockData.users.find((u) => u.telegram_id.toString() === telegram_id?.toString());
        return { rows: user ? [user] : [], rowCount: user ? 1 : 0, command: 'SELECT', oid: 0, fields: [] };
    }

    if (compactText.includes('select id, primary_currency from users where telegram_id')) {
        const telegram_id = params?.[0];
        const user = mockData.users.find((u) => u.telegram_id.toString() === telegram_id?.toString());
        return { rows: user ? [user] : [], rowCount: user ? 1 : 0, command: 'SELECT', oid: 0, fields: [] };
    }

    // Exchange rates & Analytics
    if (compactText.includes('from exchange_rates')) {
        return {
            rows: mockData.exchange_rates,
            rowCount: mockData.exchange_rates.length,
            command: 'SELECT',
            oid: 0,
            fields: [],
        };
    }

    if (compactText.includes('insert into exchange_rates')) {
        const [code, rate] = params || [];
        const existing = mockData.exchange_rates.find((r) => r.code === code);
        if (existing) existing.rate = Number(rate);
        else mockData.exchange_rates.push({ code, rate: Number(rate) });
        return { rows: [], rowCount: 1, command: 'INSERT', oid: 0, fields: [] };
    }

    if (compactText.includes('insert into analytics_events')) {
        mockData.analytics_events.push({
            id: nextMockId('evt'),
            user_id: params?.[0],
            event_name: params?.[1],
            metadata: params?.[2],
            created_at: new Date(),
        });
        return { rows: [], rowCount: 1, command: 'INSERT', oid: 0, fields: [] };
    }

    // API Tokens CRUD
    if (compactText.includes('count(*)::int as active_count from api_tokens')) {
        const userId = params?.[0];
        const count = mockData.api_tokens.filter((t) => t.user_id === userId && !t.revoked_at).length;
        return { rows: [{ active_count: count }], rowCount: 1, command: 'SELECT', oid: 0, fields: [] };
    }

    if (compactText.includes('insert into api_tokens')) {
        const [userId, name, tokenPrefix, tokenHash, scope, expiresAt] = params || [];
        const row = {
            id: nextMockUuid(),
            user_id: userId,
            name,
            token_prefix: tokenPrefix,
            token_hash: tokenHash,
            scope,
            expires_at: expiresAt ?? null,
            last_used_at: null,
            revoked_at: null,
            created_at: new Date(),
        };
        mockData.api_tokens.push(row);
        return { rows: [row], rowCount: 1, command: 'INSERT', oid: 0, fields: [] };
    }

    if (compactText.includes('from api_tokens') && compactText.startsWith('select')) {
        const userId = params?.[0];
        const rows = mockData.api_tokens
            .filter((t) => t.user_id === userId && !t.revoked_at)
            .sort((a, b) => b.created_at.getTime() - a.created_at.getTime());
        return { rows, rowCount: rows.length, command: 'SELECT', oid: 0, fields: [] };
    }

    if (compactText.startsWith('update api_tokens set revoked_at')) {
        const [id, userId] = params || [];
        const token = mockData.api_tokens.find((t) => t.id === id && t.user_id === userId && !t.revoked_at);
        if (token) {
            token.revoked_at = new Date();
            return { rows: [{ id: token.id }], rowCount: 1, command: 'UPDATE', oid: 0, fields: [] };
        }
        return { rows: [], rowCount: 0, command: 'UPDATE', oid: 0, fields: [] };
    }

    // Find existing domain services for sync
    if (
        compactText.includes('select id, name, end_date from services') &&
        compactText.includes("category = 'domain'") &&
        compactText.includes('lower(trim(name)) = any($2)')
    ) {
        const userId = params?.[0];
        const requestedNames = (params?.[1] || []).map((value: string) => normalizeMockDomainName(value));
        const services = mockData.services
            .filter(
                (service) =>
                    service.user_id === userId &&
                    service.category === 'domain' &&
                    !service.archived_at &&
                    requestedNames.includes(normalizeMockDomainName(service.name)),
            )
            .map((service) => ({
                id: service.id,
                name: service.name,
                end_date: service.end_date,
            }));
        return { rows: services, rowCount: services.length, command: 'SELECT', oid: 0, fields: [] };
    }

    // List Services (API & Bot)
    if (compactText.includes('from services s') && compactText.includes('join users u')) {
        if (compactText.includes('where s.id = $1 and u.telegram_id = $2')) {
            const [serviceId, tgId] = params || [];
            const user = mockData.users.find((u) => u.telegram_id.toString() === tgId?.toString());
            const service = user ? mockData.services.find((s) => s.id === serviceId && s.user_id === user.id) : null;
            if (!service) return { rows: [], rowCount: 0, command: 'SELECT', oid: 0, fields: [] };
            return { rows: [{ ...service, primary_currency: user.primary_currency }], rowCount: 1, command: 'SELECT', oid: 0, fields: [] };
        }

        const userId = params?.[0];
        const user = mockData.users.find((u) => u.id === userId);
        const userCurrency = user?.primary_currency || 'RUB';
        const ratesMap = Object.fromEntries(mockData.exchange_rates.map((r) => [r.code, r.rate]));
        const toRate = ratesMap[userCurrency] || 1;

        let rows = mockData.services.filter((s) => s.user_id === userId);
        if (compactText.includes('s.archived_at is null')) {
            rows = rows.filter((s) => !s.archived_at);
        } else if (compactText.includes('s.archived_at is not null')) {
            rows = rows.filter((s) => Boolean(s.archived_at));
        }

        if (compactText.includes('s.id = $2')) {
            const targetId = params?.[1];
            rows = rows.filter((s) => s.id === targetId);
        }

        rows = rows
            .map((s) => {
                const fromRate = ratesMap[s.currency] || 1;
                const converted_price = fromRate > 0 ? (Number(s.price || 0) / fromRate) * toRate : Number(s.price || 0);
                return {
                    ...s,
                    user_currency: userCurrency,
                    converted_price,
                };
            })
            .sort((a, b) => String(a.end_date).localeCompare(String(b.end_date)));

        return { rows, rowCount: rows.length, command: 'SELECT', oid: 0, fields: [] };
    }

    if (compactText.includes('from services') && compactText.includes('where user_id = $1')) {
        const userId = params?.[0];
        let services = mockData.services.filter((s) => s.user_id === userId);
        if (compactText.includes('archived_at is null')) {
            services = services.filter((s) => !s.archived_at);
        } else if (compactText.includes('archived_at is not null')) {
            services = services.filter((s) => Boolean(s.archived_at));
        }
        services = services.slice().sort((a, b) => String(a.end_date).localeCompare(String(b.end_date)));
        return { rows: services, rowCount: services.length, command: 'SELECT', oid: 0, fields: [] };
    }

    if (compactText.includes('select * from services where id = $1')) {
        const id = params?.[0];
        const service = mockData.services.find((s) => s.id === id);
        return { rows: service ? [service] : [], rowCount: service ? 1 : 0, command: 'SELECT', oid: 0, fields: [] };
    }

    // Insert Service
    if (normalizedText.includes('insert into services')) {
        const isFixedDomain = compactText.includes("values ($1, 'domain', $2, $3, $4, $5, $6, $7)");
        const isUrlFirst = compactText.includes('url, login, price, currency');
        const userId = params?.[0];
        const category = isFixedDomain ? 'domain' : params?.[1];
        const name = isFixedDomain ? params?.[1] : params?.[2];
        const endDate = isFixedDomain ? params?.[2] : params?.[3];
        const url = isFixedDomain ? params?.[3] : isUrlFirst ? params?.[4] : params?.[6];
        const login = isFixedDomain ? params?.[4] : isUrlFirst ? params?.[5] : params?.[7];
        const price = isFixedDomain ? (params?.[5] ?? 0) : isUrlFirst ? (params?.[6] ?? 0) : (params?.[4] ?? 0);
        const currency = isFixedDomain ? (params?.[6] ?? 'RUB') : isUrlFirst ? (params?.[7] ?? 'RUB') : (params?.[5] ?? 'RUB');
        const newService = {
            id: nextMockUuid(),
            user_id: userId,
            category,
            name,
            end_date: endDate,
            price: Number(price) || 0,
            currency,
            url: url ?? null,
            login: login ?? null,
            archived_at: null,
            created_at: new Date(),
            updated_at: new Date(),
        };
        mockData.services.push(newService);
        return { rows: [newService], rowCount: 1, command: 'INSERT', oid: 0, fields: [] };
    }

    // Archive / Unarchive single & bulk
    if (compactText.includes('set archived_at = coalesce(archived_at, now())')) {
        if (compactText.includes('id = any($1)')) {
            const [ids, userId] = params || [];
            const idSet = new Set(ids || []);
            let count = 0;
            for (const s of mockData.services) {
                if (idSet.has(s.id) && s.user_id === userId) {
                    if (!s.archived_at) s.archived_at = new Date();
                    s.updated_at = new Date();
                    count += 1;
                }
            }
            return { rows: [], rowCount: count, command: 'UPDATE', oid: 0, fields: [] };
        }
        const [id, param2] = params || [];
        const user = mockData.users.find((u) => u.telegram_id.toString() === param2?.toString());
        const userId = user ? user.id : param2;
        const service = mockData.services.find((s) => s.id === id && s.user_id === userId);
        if (!service) return { rows: [], rowCount: 0, command: 'UPDATE', oid: 0, fields: [] };
        if (!service.archived_at) service.archived_at = new Date();
        service.updated_at = new Date();
        return { rows: [service], rowCount: 1, command: 'UPDATE', oid: 0, fields: [] };
    }

    if (compactText.includes('set archived_at = null')) {
        const [id, param2] = params || [];
        const user = mockData.users.find((u) => u.telegram_id.toString() === param2?.toString());
        const userId = user ? user.id : param2;
        const service = mockData.services.find((s) => s.id === id && s.user_id === userId);
        if (!service) return { rows: [], rowCount: 0, command: 'UPDATE', oid: 0, fields: [] };
        service.archived_at = null;
        service.updated_at = new Date();
        return { rows: [service], rowCount: 1, command: 'UPDATE', oid: 0, fields: [] };
    }

    // Partial PATCH update
    if (compactText.startsWith('update services set') && compactText.includes('coalesce') && compactText.includes('where id =')) {
        const [name, category, endDate, price, currency, hasUrl, url, hasLogin, login, id, userId] = params || [];
        const service = mockData.services.find((s) => s.id === id && s.user_id === userId);
        if (!service) return { rows: [], rowCount: 0, command: 'UPDATE', oid: 0, fields: [] };
        if (name !== null && name !== undefined) service.name = name;
        if (category !== null && category !== undefined) service.category = category;
        if (endDate !== null && endDate !== undefined) service.end_date = endDate;
        if (price !== null && price !== undefined) service.price = Number(price);
        if (currency !== null && currency !== undefined) service.currency = currency;
        if (hasUrl) service.url = url;
        if (hasLogin) service.login = login;
        service.updated_at = new Date();
        return { rows: [service], rowCount: 1, command: 'UPDATE', oid: 0, fields: [] };
    }

    // Full PUT update
    if (compactText.includes('update services set name = $1')) {
        const hasPriceCurrency = Array.isArray(params) && params.length >= 9;
        const id = hasPriceCurrency ? params?.[7] : params?.[5];
        const userId = hasPriceCurrency ? params?.[8] : params?.[6];
        const service = mockData.services.find((s) => s.id === id && s.user_id === userId);
        if (service) {
            service.name = params?.[0];
            service.category = params?.[1];
            service.end_date = params?.[2];
            service.url = params?.[3];
            service.login = params?.[4];
            if (hasPriceCurrency) {
                service.price = Number(params?.[5]) || 0;
                service.currency = params?.[6];
            }
            service.updated_at = new Date();
            return { rows: [service], rowCount: 1, command: 'UPDATE', oid: 0, fields: [] };
        }
        return { rows: [], rowCount: 0, command: 'UPDATE', oid: 0, fields: [] };
    }

    // Bulk sync end_date update with ownership check
    if (compactText.includes('update services set end_date = $1 where id = $2 and user_id = $3')) {
        const [newEndDate, id, userId] = params || [];
        const service = mockData.services.find((s) => s.id === id && s.user_id === userId);
        if (service) {
            service.end_date = newEndDate;
            service.updated_at = new Date();
            return { rows: [service], rowCount: 1, command: 'UPDATE', oid: 0, fields: [] };
        }
        return { rows: [], rowCount: 0, command: 'UPDATE', oid: 0, fields: [] };
    }

    // Bot snooze/renew update
    if (compactText.includes('update services set end_date = $1 where id = $2')) {
        const [newEndDate, id, tgId] = params || [];
        const user = tgId ? mockData.users.find((u) => u.telegram_id.toString() === tgId.toString()) : null;
        const service = mockData.services.find((s) => s.id === id && (!user || s.user_id === user.id));
        if (service) {
            service.end_date = newEndDate;
            service.updated_at = new Date();
            return { rows: [service], rowCount: 1, command: 'UPDATE', oid: 0, fields: [] };
        }
        return { rows: [], rowCount: 0, command: 'UPDATE', oid: 0, fields: [] };
    }

    // Bulk Delete
    if (compactText.includes('delete from services where id = any($1)')) {
        const [ids, userId] = params || [];
        const idSet = new Set(ids || []);
        const before = mockData.services.length;
        mockData.services = mockData.services.filter((s) => !(idSet.has(s.id) && s.user_id === userId));
        return { rows: [], rowCount: before - mockData.services.length, command: 'DELETE', oid: 0, fields: [] };
    }

    // Single Delete Service
    if (normalizedText.includes('delete from services')) {
        const id = params?.[0];
        const param2 = params?.[1];
        const user = param2 ? mockData.users.find((u) => u.telegram_id.toString() === param2.toString()) : null;
        const targetUserId = user ? user.id : param2;
        const index = mockData.services.findIndex((s) => s.id === id && (!targetUserId || s.user_id === targetUserId));
        if (index !== -1) {
            const deleted = mockData.services[index];
            mockData.services.splice(index, 1);
            return { rows: [deleted], rowCount: 1, command: 'DELETE', oid: 0, fields: [] };
        }
        return { rows: [], rowCount: 0, command: 'DELETE', oid: 0, fields: [] };
    }

    return { rows: [], rowCount: 0, command: 'UNKNOWN', oid: 0, fields: [] };
};

export function resetMockData() {
    mockData.services = [];
    mockData.api_tokens = [];
    mockData.analytics_events = [];
    mockData.notification_deliveries = [];
}
