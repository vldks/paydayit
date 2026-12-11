import { z } from 'zod';

export const SERVICE_CATEGORIES = ['server', 'domain', 'saas', 'ai', 'ssl', 'hosting', 'vpn', 'other'] as const;
export type ServiceCategory = (typeof SERVICE_CATEGORIES)[number];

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
export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number];

export const SUPPORTED_LANGUAGES = ['ru', 'en'] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

/**
 * Validates a strict YYYY-MM-DD calendar date (rejecting impossible dates like 2026-02-30).
 */
export function isValidCalendarDate(dateStr: string): boolean {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
    if (!match) return false;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return false;
    const utc = new Date(Date.UTC(year, month - 1, day));
    return (
        utc.getUTCFullYear() === year &&
        utc.getUTCMonth() === month - 1 &&
        utc.getUTCDate() === day
    );
}

/**
 * Shifts a YYYY-MM-DD calendar date in UTC, clamping month/year renewals (e.g. Jan 31 + 1m -> Feb 28/29).
 */
export function shiftCalendarDate(
    value: string | Date,
    delta: { days?: number; months?: number; years?: number },
): string {
    const iso = value instanceof Date ? value.toISOString().slice(0, 10) : String(value).trim().slice(0, 10);
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (!match) throw new Error(`Invalid date value: ${iso}`);
    const year = Number(match[1]);
    const monthIndex = Number(match[2]) - 1;
    const day = Number(match[3]);

    if (delta.days) {
        const d = new Date(Date.UTC(year, monthIndex, day + delta.days));
        return d.toISOString().slice(0, 10);
    }

    const targetYear = year + (delta.years ?? 0);
    const totalMonths = targetYear * 12 + monthIndex + (delta.months ?? 0);
    const finalYear = Math.floor(totalMonths / 12);
    const finalMonth = ((totalMonths % 12) + 12) % 12;
    const maxDay = new Date(Date.UTC(finalYear, finalMonth + 1, 0)).getUTCDate();
    const clampedDay = Math.min(day, maxDay);
    return new Date(Date.UTC(finalYear, finalMonth, clampedDay)).toISOString().slice(0, 10);
}

export const uuidSchema = z.string().uuid();

export const calendarDateSchema = z
    .string()
    .trim()
    .refine(isValidCalendarDate, { message: 'Invalid calendar date (expected YYYY-MM-DD)' });

const optionalText = (maxLen: number) =>
    z.preprocess(
        (val) => (val === '' || val === undefined ? null : val),
        z.string().trim().max(maxLen).nullable().optional(),
    );

export const serviceCreateSchema = z.object({
    name: z.string().trim().min(1).max(255),
    category: z.enum(SERVICE_CATEGORIES).optional().default('other'),
    end_date: calendarDateSchema,
    price: z.number().finite().min(0).max(999_999_999_999.99).optional().default(0),
    currency: z.enum(SUPPORTED_CURRENCIES).optional().default('RUB'),
    url: optionalText(2000),
    login: optionalText(255),
});

export const servicePutSchema = serviceCreateSchema.extend({
    category: z.enum(SERVICE_CATEGORIES),
});

export const servicePatchSchema = z
    .object({
        name: z.string().trim().min(1).max(255).optional(),
        category: z.enum(SERVICE_CATEGORIES).optional(),
        end_date: calendarDateSchema.optional(),
        price: z.number().finite().min(0).max(999_999_999_999.99).optional(),
        currency: z.enum(SUPPORTED_CURRENCIES).optional(),
        url: optionalText(2000),
        login: optionalText(255),
    })
    .refine((data) => Object.keys(data).length > 0, {
        message: 'At least one field must be provided',
    });

export const bulkIdsSchema = z.object({
    ids: z.array(uuidSchema).min(1).max(100),
});
