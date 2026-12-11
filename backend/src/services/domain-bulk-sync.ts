import { db, DbExecutor } from '../db';
import {
    DomainBulkItem,
    ExistingDomainService,
    planDomainBulkSync,
    normalizeDomainName,
} from '../utils/domain-sync';

export interface DomainBulkSyncResult {
    items: ReturnType<typeof planDomainBulkSync>['items'];
    created: number;
    updated: number;
    unchanged: number;
    createdRows: any[];
    updatedRows: any[];
}

export async function syncDomainBulkServices(userId: string, services: DomainBulkItem[], scopedExecutor?: DbExecutor): Promise<DomainBulkSyncResult> {
    const normalizedServices = services
        .map((service) => ({
            ...service,
            name: normalizeDomainName(service.name),
            end_date: service.end_date.trim().split('T')[0],
        }))
        .filter((service) => service.name.length > 0);

    if (normalizedServices.length === 0) {
        return {
            items: [],
            created: 0,
            updated: 0,
            unchanged: 0,
            createdRows: [],
            updatedRows: [],
        };
    }

    const client = scopedExecutor
        ? {
            query: (text: string, params?: any[]) => /^\s*(begin|commit|rollback)\s*$/i.test(text)
                ? Promise.resolve({ rows: [], rowCount: 0, command: text.trim().toUpperCase() })
                : scopedExecutor.query(text, params),
            release: () => {},
        }
        : await db.getClient();

    try {
        const uniqueNames = Array.from(new Set(normalizedServices.map((service) => service.name)));
        const existingRes = await client.query(
            `
                SELECT id, name, end_date
                FROM services
                WHERE user_id = $1
                  AND category = 'domain'
                  AND archived_at IS NULL
                  AND lower(trim(name)) = ANY($2)
            `,
            [userId, uniqueNames],
        );

        const existingServices: ExistingDomainService[] = existingRes.rows.map((row: any) => ({
            id: row.id,
            name: row.name,
            end_date: row.end_date,
        }));

        const plan = planDomainBulkSync(existingServices, normalizedServices);
        const createdRows: any[] = [];
        const updatedRows: any[] = [];

        await client.query('BEGIN');

        for (const item of plan.toInsert) {
            const result = await client.query(
                `
                    INSERT INTO services (user_id, category, name, end_date, url, login, price, currency)
                    VALUES ($1, 'domain', $2, $3, $4, $5, $6, $7)
                    RETURNING *
                `,
                [
                    userId,
                    item.name,
                    item.end_date,
                    item.url || null,
                    item.login || null,
                    item.price ?? 0,
                    item.currency ?? 'RUB',
                ],
            );
            if (result.rows[0]) createdRows.push(result.rows[0]);
        }

        for (const item of plan.toUpdate) {
            const result = await client.query(
                `
                    UPDATE services
                    SET end_date = $1
                    WHERE id = $2 AND user_id = $3
                    RETURNING *
                `,
                [item.end_date, item.id, userId],
            );
            if (result.rows[0]) updatedRows.push(result.rows[0]);
        }

        await client.query('COMMIT');

        return {
            items: plan.items,
            created: plan.counts.created,
            updated: plan.counts.updated,
            unchanged: plan.counts.unchanged,
            createdRows,
            updatedRows,
        };
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}
