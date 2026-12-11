import { type DomainInfo } from './rdap';
import {
    type ExistingDomainService,
    normalizeDomainName,
    planDomainBulkSync,
} from './domain-sync';
import { escapeHtml } from './html';

export type DomainPreviewAction = 'created' | 'updated' | 'unchanged' | 'not_found';

export interface DomainPreviewItem extends DomainInfo {
    action: DomainPreviewAction;
    currentEndDate?: string;
}

export type QueryLike = (text: string, params?: any[]) => Promise<{ rows: any[] }>;

const LABELS: Record<'en' | 'ru', Record<DomainPreviewAction, string>> = {
    en: {
        created: 'Will be added',
        updated: 'Will be updated',
        unchanged: 'Unchanged',
        not_found: 'Not found',
    },
    ru: {
        created: 'Добавится',
        updated: 'Обновится',
        unchanged: 'Без изменений',
        not_found: 'Не найден',
    },
};

const ICONS: Record<DomainPreviewAction, string> = {
    created: '🟢',
    updated: '🟡',
    unchanged: '⚪',
    not_found: '❌',
};

export function getDomainPreviewLabel(action: DomainPreviewAction, lang: 'en' | 'ru') {
    return LABELS[lang][action];
}

export function buildDomainPreview(
    existingServices: ExistingDomainService[],
    lookupResults: DomainInfo[],
): DomainPreviewItem[] {
    const successfulResults = lookupResults.filter((result) => result.success && result.expirationDate);
    const plan = planDomainBulkSync(
        existingServices,
        successfulResults.map((result) => ({
            name: result.domain,
            end_date: result.expirationDate as string,
            url: result.registrar || 'RDAP',
            login: '',
        })),
    );

    const plannedByName = new Map(
        plan.items.map((item) => [normalizeDomainName(item.name), item] as const),
    );

    return lookupResults.map((result) => {
        if (!result.success || !result.expirationDate) {
            return {
                ...result,
                action: 'not_found',
            };
        }

        const planned = plannedByName.get(normalizeDomainName(result.domain));
        if (!planned) {
            return {
                ...result,
                action: 'created',
            };
        }

        return {
            ...result,
            action: planned.action,
            currentEndDate: planned.previousEndDate,
        };
    });
}

export async function loadDomainServicesForTelegramUser(
    telegramId: number,
    query: QueryLike,
): Promise<ExistingDomainService[]> {
    const userRes = await query(
        'SELECT id FROM users WHERE telegram_id = $1',
        [telegramId],
    );

    const userId = userRes.rows[0]?.id;
    if (!userId) {
        return [];
    }

    const servicesRes = await query(
        `
            SELECT id, name, end_date
            FROM services
            WHERE user_id = $1
              AND category = 'domain'
              AND archived_at IS NULL
        `,
        [userId],
    );

    return servicesRes.rows.map((row: any) => ({
        id: row.id,
        name: row.name,
        end_date: row.end_date,
    }));
}

export function formatDomainPreviewLine(item: DomainPreviewItem, lang: 'en' | 'ru') {
    const label = escapeHtml(getDomainPreviewLabel(item.action, lang));
    const domain = escapeHtml(item.domain);
    const icon = ICONS[item.action];

    if (item.action === 'not_found') {
        return `${icon} <b>${domain}</b> <code>${label}</code>`;
    }

    const expirationDate = escapeHtml(item.expirationDate || '');
    const registrar = item.registrar ? ` • ${escapeHtml(item.registrar)}` : '';
    return `${icon} <b>${domain}</b> <code>${label}</code> — ${expirationDate}${registrar}`;
}
