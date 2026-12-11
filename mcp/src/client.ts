export const SERVICE_CATEGORIES = ['server', 'domain', 'saas', 'ai', 'ssl', 'hosting', 'vpn', 'other'] as const;
export const SUPPORTED_CURRENCIES = [
    'RUB',
    'USD',
    'EUR',
    'GBP',
    'TRY',
    'KZT',
    'BYN',
    'AED',
    'CNY',
    'CHF',
    'JPY',
    'CAD',
    'PLN',
] as const;

export interface PayDayItClientConfig {
    apiUrl: string;
    token: string;
    timeoutMs?: number;
    fetchImpl?: typeof fetch;
}

export class PayDayItClient {
    private readonly baseUrl: string;
    private readonly token: string;
    private readonly timeoutMs: number;
    private readonly fetchFn: typeof fetch;

    constructor(config: PayDayItClientConfig) {
        const rawUrl = config.apiUrl.trim().replace(/\/+$/, '');
        const parsed = new URL(rawUrl);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
            throw new Error(`Unsupported PAYDAYIT_API_URL protocol: ${parsed.protocol}`);
        }
        const token = config.token.trim();
        if (!token) {
            throw new Error('PAYDAYIT_API_TOKEN is required');
        }
        this.baseUrl = parsed.toString().replace(/\/+$/, '');
        this.token = token;
        this.timeoutMs = config.timeoutMs ?? 30_000;
        this.fetchFn = config.fetchImpl ?? fetch;
    }

    private sanitize(text: string): string {
        return text.replaceAll(this.token, '[REDACTED]');
    }

    private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
        const url = `${this.baseUrl}${path.startsWith('/') ? '' : '/'}${path}`;
        const headers = new Headers(init.headers);
        headers.set('Authorization', `Bearer ${this.token}`);
        if (init.body && !headers.has('Content-Type')) {
            headers.set('Content-Type', 'application/json');
        }

        try {
            const response = await this.fetchFn(url, {
                ...init,
                headers,
                signal: AbortSignal.timeout(this.timeoutMs),
            });

            if (!response.ok) {
                const payload = await response.json().catch(() => ({} as { error?: string; message?: string }));
                const detail = payload.error || payload.message || response.statusText || `HTTP ${response.status}`;
                throw new Error(this.sanitize(`PayDayIT API ${response.status}: ${detail}`));
            }

            return (await response.json()) as T;
        } catch (err: any) {
            throw new Error(this.sanitize(err?.message || 'PayDayIT API request failed'));
        }
    }

    listServices(params: { status?: 'active' | 'archived' | 'all'; category?: string; search?: string; expiring_within_days?: number } = {}) {
        const qs = new URLSearchParams();
        if (params.status) qs.set('status', params.status);
        if (params.category) qs.set('category', params.category);
        if (params.search) qs.set('search', params.search);
        if (typeof params.expiring_within_days === 'number') {
            qs.set('expiring_days', String(params.expiring_within_days));
        }
        const suffix = qs.toString() ? `?${qs.toString()}` : '';
        return this.request<any[]>(`/api/services${suffix}`);
    }

    getService(id: string) {
        return this.request<any>(`/api/services/${encodeURIComponent(id)}`);
    }

    async getAccountSummary() {
        const [user, services, rates] = await Promise.all([
            this.request<any>('/api/me'),
            this.request<any[]>('/api/services?status=all'),
            this.request<Record<string, number>>('/api/currencies'),
        ]);
        const active = services.filter((s) => !s.archived_at);
        const archived = services.filter((s) => Boolean(s.archived_at));
        const monthlyTotal = active.reduce((sum, s) => sum + (Number(s.converted_price) || 0), 0);
        return {
            user,
            active_count: active.length,
            archived_count: archived.length,
            monthly_total_converted: Math.round(monthlyTotal * 100) / 100,
            exchange_rates_usd: rates,
        };
    }

    createService(data: Record<string, unknown>) {
        return this.request<any>('/api/services', {
            method: 'POST',
            body: JSON.stringify(data),
        });
    }

    updateService(id: string, patch: Record<string, unknown>) {
        return this.request<any>(`/api/services/${encodeURIComponent(id)}`, {
            method: 'PATCH',
            body: JSON.stringify(patch),
        });
    }

    archiveService(id: string) {
        return this.request<any>(`/api/services/${encodeURIComponent(id)}/archive`, {
            method: 'POST',
        });
    }

    unarchiveService(id: string) {
        return this.request<any>(`/api/services/${encodeURIComponent(id)}/unarchive`, {
            method: 'POST',
        });
    }

    deleteService(id: string) {
        return this.request<any>(`/api/services/${encodeURIComponent(id)}`, {
            method: 'DELETE',
        });
    }

    lookupDomains(domains: string[]) {
        return this.request<any[]>('/api/domains/lookup', {
            method: 'POST',
            body: JSON.stringify({ domains }),
        });
    }

    bulkSyncDomains(domains: Array<Record<string, unknown>>) {
        return this.request<any>('/api/services/bulk', {
            method: 'POST',
            body: JSON.stringify({
                services: domains.map((d) => ({ ...d, category: 'domain' })),
            }),
        });
    }
}
