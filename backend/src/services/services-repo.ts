import { DbExecutor } from '../db';
import { ServiceCategory, SupportedCurrency } from '../utils/validation';

export type ServiceStatusFilter = 'active' | 'archived' | 'all';

export interface ListServicesFilters {
    status?: ServiceStatusFilter;
    category?: string;
    search?: string;
    expiringWithinDays?: number;
}

export interface ServiceInput {
    name: string;
    category: ServiceCategory;
    end_date: string;
    price: number;
    currency: SupportedCurrency;
    url?: string | null;
    login?: string | null;
}

export interface ServicePatchInput {
    name?: string;
    category?: ServiceCategory;
    end_date?: string;
    price?: number;
    currency?: SupportedCurrency;
    url?: string | null;
    login?: string | null;
}

function getCalendarDaysLeft(endDateValue: string | Date): number {
    const iso = endDateValue instanceof Date ? endDateValue.toISOString().slice(0, 10) : String(endDateValue).slice(0, 10);
    const todayIso = new Date().toISOString().slice(0, 10);
    const endMs = Date.parse(`${iso}T00:00:00Z`);
    const todayMs = Date.parse(`${todayIso}T00:00:00Z`);
    return Math.ceil((endMs - todayMs) / (1000 * 3600 * 24));
}

export async function listUserServices(executor: DbExecutor, userId: string, filters: ListServicesFilters = {}) {
    const status = filters.status || 'active';
    const archiveClause =
        status === 'active'
            ? 'AND s.archived_at IS NULL'
            : status === 'archived'
                ? 'AND s.archived_at IS NOT NULL'
                : '';

    const res = await executor.query(
        `
            SELECT
                s.*,
                u.primary_currency as user_currency,
                CASE
                    WHEN r_orig.rate IS NOT NULL AND r_user.rate IS NOT NULL AND r_orig.rate > 0
                    THEN (s.price / r_orig.rate * r_user.rate)
                    ELSE s.price
                END as converted_price
            FROM services s
            JOIN users u ON u.id = s.user_id
            LEFT JOIN exchange_rates r_orig ON r_orig.code = s.currency
            LEFT JOIN exchange_rates r_user ON r_user.code = u.primary_currency
            WHERE s.user_id = $1
            ${archiveClause}
            ORDER BY s.end_date ASC
        `,
        [userId],
    );

    let rows: any[] = res.rows;
    if (filters.category) {
        const cat = filters.category.trim().toLowerCase();
        rows = rows.filter((row) => String(row.category).toLowerCase() === cat);
    }
    if (filters.search) {
        const needle = filters.search.trim().toLowerCase();
        rows = rows.filter(
            (row) =>
                String(row.name || '').toLowerCase().includes(needle) ||
                String(row.url || '').toLowerCase().includes(needle),
        );
    }
    if (typeof filters.expiringWithinDays === 'number' && Number.isFinite(filters.expiringWithinDays)) {
        rows = rows.filter((row) => getCalendarDaysLeft(row.end_date) <= filters.expiringWithinDays!);
    }

    return rows;
}

export async function getUserServiceById(executor: DbExecutor, userId: string, serviceId: string) {
    const res = await executor.query(
        `
            SELECT
                s.*,
                u.primary_currency as user_currency,
                CASE
                    WHEN r_orig.rate IS NOT NULL AND r_user.rate IS NOT NULL AND r_orig.rate > 0
                    THEN (s.price / r_orig.rate * r_user.rate)
                    ELSE s.price
                END as converted_price
            FROM services s
            JOIN users u ON u.id = s.user_id
            LEFT JOIN exchange_rates r_orig ON r_orig.code = s.currency
            LEFT JOIN exchange_rates r_user ON r_user.code = u.primary_currency
            WHERE s.user_id = $1 AND s.id = $2
            LIMIT 1
        `,
        [userId, serviceId],
    );
    return res.rows[0] || null;
}

export async function createUserService(executor: DbExecutor, userId: string, data: ServiceInput) {
    const res = await executor.query(
        `
            INSERT INTO services (user_id, category, name, end_date, price, currency, url, login)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            RETURNING *
        `,
        [userId, data.category, data.name, data.end_date, data.price, data.currency, data.url ?? null, data.login ?? null],
    );
    return res.rows[0];
}

export async function updateUserServicePut(executor: DbExecutor, userId: string, serviceId: string, data: ServiceInput) {
    const res = await executor.query(
        `
            UPDATE services
            SET name = $1, category = $2, end_date = $3, url = $4, login = $5, price = $6, currency = $7, updated_at = NOW()
            WHERE id = $8 AND user_id = $9
            RETURNING *
        `,
        [
            data.name,
            data.category,
            data.end_date,
            data.url ?? null,
            data.login ?? null,
            data.price,
            data.currency,
            serviceId,
            userId,
        ],
    );
    return res.rows[0] || null;
}

export async function updateUserServicePatch(executor: DbExecutor, userId: string, serviceId: string, data: ServicePatchInput) {
    const hasUrl = Object.prototype.hasOwnProperty.call(data, 'url');
    const hasLogin = Object.prototype.hasOwnProperty.call(data, 'login');
    const res = await executor.query(
        `
            UPDATE services
            SET
                name = COALESCE($1, name),
                category = COALESCE($2, category),
                end_date = COALESCE($3, end_date),
                price = COALESCE($4, price),
                currency = COALESCE($5, currency),
                url = CASE WHEN $6 THEN $7 ELSE url END,
                login = CASE WHEN $8 THEN $9 ELSE login END,
                updated_at = NOW()
            WHERE id = $10 AND user_id = $11
            RETURNING *
        `,
        [
            data.name ?? null,
            data.category ?? null,
            data.end_date ?? null,
            data.price ?? null,
            data.currency ?? null,
            hasUrl,
            data.url ?? null,
            hasLogin,
            data.login ?? null,
            serviceId,
            userId,
        ],
    );
    return res.rows[0] || null;
}

export async function archiveUserService(executor: DbExecutor, userId: string, serviceId: string) {
    const res = await executor.query(
        `
            UPDATE services
            SET archived_at = COALESCE(archived_at, NOW()), updated_at = NOW()
            WHERE id = $1 AND user_id = $2
            RETURNING *
        `,
        [serviceId, userId],
    );
    return res.rows[0] || null;
}

export async function unarchiveUserService(executor: DbExecutor, userId: string, serviceId: string) {
    const res = await executor.query(
        `
            UPDATE services
            SET archived_at = NULL, updated_at = NOW()
            WHERE id = $1 AND user_id = $2
            RETURNING *
        `,
        [serviceId, userId],
    );
    return res.rows[0] || null;
}

export async function bulkArchiveUserServices(executor: DbExecutor, userId: string, ids: string[]) {
    const res = await executor.query(
        `
            UPDATE services
            SET archived_at = COALESCE(archived_at, NOW()), updated_at = NOW()
            WHERE id = ANY($1) AND user_id = $2
        `,
        [ids, userId],
    );
    return res.rowCount ?? 0;
}

export async function bulkDeleteUserServices(executor: DbExecutor, userId: string, ids: string[]) {
    const res = await executor.query(
        `DELETE FROM services WHERE id = ANY($1) AND user_id = $2`,
        [ids, userId],
    );
    return res.rowCount ?? 0;
}

export async function deleteUserService(executor: DbExecutor, userId: string, serviceId: string) {
    const res = await executor.query(
        `DELETE FROM services WHERE id = $1 AND user_id = $2 RETURNING id`,
        [serviceId, userId],
    );
    return res.rows[0] || null;
}
