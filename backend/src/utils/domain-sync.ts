export interface DomainBulkItem {
    name: string;
    end_date: string;
    url?: string | null;
    login?: string | null;
    price?: number;
    currency?: string;
}

export interface ExistingDomainService {
    id: string;
    name: string;
    end_date: string | Date;
}

export type DomainSyncAction = 'created' | 'updated' | 'unchanged';

export interface DomainSyncItem extends DomainBulkItem {
    action: DomainSyncAction;
    serviceId?: string;
    previousEndDate?: string;
}

export interface DomainSyncPlan {
    items: DomainSyncItem[];
    toInsert: DomainBulkItem[];
    toUpdate: Array<{ id: string; end_date: string }>;
    counts: {
        created: number;
        updated: number;
        unchanged: number;
    };
}

export const normalizeDomainName = (name: string) => {
    return name.trim().toLowerCase().replace(/\.$/, '');
};

export const normalizeDateValue = (value: string | Date) => {
    if (value instanceof Date) {
        return value.toISOString().split('T')[0];
    }

    return value.trim().split('T')[0];
};

export function planDomainBulkSync(
    existingServices: ExistingDomainService[],
    incomingServices: DomainBulkItem[],
): DomainSyncPlan {
    const existingByName = new Map<string, ExistingDomainService>();
    for (const service of existingServices) {
        existingByName.set(normalizeDomainName(service.name), service);
    }

    const incomingByName = new Map<string, DomainBulkItem>();
    for (const service of incomingServices) {
        const normalizedName = normalizeDomainName(service.name);
        if (!normalizedName) continue;

        incomingByName.set(normalizedName, {
            ...service,
            name: normalizedName,
            end_date: normalizeDateValue(service.end_date),
        });
    }

    const items: DomainSyncItem[] = [];
    const toInsert: DomainBulkItem[] = [];
    const toUpdate: Array<{ id: string; end_date: string }> = [];
    const counts = {
        created: 0,
        updated: 0,
        unchanged: 0,
    };

    for (const [name, service] of incomingByName.entries()) {
        const existing = existingByName.get(name);
        const desiredEndDate = normalizeDateValue(service.end_date);

        if (!existing) {
            counts.created += 1;
            toInsert.push({ ...service, name, end_date: desiredEndDate });
            items.push({
                ...service,
                name,
                end_date: desiredEndDate,
                action: 'created',
            });
            continue;
        }

        const currentEndDate = normalizeDateValue(existing.end_date);
        if (currentEndDate === desiredEndDate) {
            counts.unchanged += 1;
            items.push({
                ...service,
                name,
                end_date: desiredEndDate,
                action: 'unchanged',
                serviceId: existing.id,
                previousEndDate: currentEndDate,
            });
            continue;
        }

        counts.updated += 1;
        toUpdate.push({ id: existing.id, end_date: desiredEndDate });
        items.push({
            ...service,
            name,
            end_date: desiredEndDate,
            action: 'updated',
            serviceId: existing.id,
            previousEndDate: currentEndDate,
        });
    }

    return { items, toInsert, toUpdate, counts };
}
