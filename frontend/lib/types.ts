export interface Service {
    id: string;
    category: string;
    name: string;
    end_date: string;
    url?: string;
    login?: string;
    price: number;
    currency: string;
    converted_price?: number;
    monthly_cost?: number;
    archived_at?: string | null;
}

export interface User {
    id: string;
    telegram_id: number;
    language_code: string;
    primary_currency: string;
    first_name?: string;
    last_name?: string;
    username?: string;
    photo_url?: string;
}

export interface ApiTokenRecord {
    id: string;
    name: string;
    token_prefix: string;
    scope: 'services:read' | 'services:write';
    expires_at: string | null;
    last_used_at: string | null;
    created_at: string;
}

export interface CreateApiTokenResponse {
    token: string;
    record: ApiTokenRecord;
}
