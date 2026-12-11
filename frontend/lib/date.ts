/**
 * Calendar-safe date helpers that avoid UTC/local off-by-one shifts on YYYY-MM-DD strings.
 */

interface TemporalPlainDateLike {
    add(duration: { months: number }, options?: { overflow: 'constrain' | 'reject' }): { toString(): string };
}

interface TemporalGlobalLike {
    PlainDate?: {
        from(iso: string): TemporalPlainDateLike;
    };
}

export function parseCalendarDate(isoDate: string): Date {
    const clean = String(isoDate || '').trim().slice(0, 10);
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
    if (!match) {
        return new Date(isoDate);
    }
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function getTodayIsoDate(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

/**
 * Adds one calendar month to a YYYY-MM-DD string (defaulting to today),
 * clamping month-end days (e.g., Jan 31 -> Feb 28/29) without timezone drift.
 */
export function addOneMonthIsoDate(baseIsoDate?: string): string {
    const clean = String(baseIsoDate || '').trim().slice(0, 10);
    const source = /^\d{4}-\d{2}-\d{2}$/.test(clean) ? clean : getTodayIsoDate();

    const temporal = (globalThis as { Temporal?: TemporalGlobalLike }).Temporal;
    if (temporal?.PlainDate) {
        try {
            return temporal.PlainDate.from(source).add({ months: 1 }, { overflow: 'constrain' }).toString();
        } catch {
            // Fall through to pure calendar arithmetic fallback
        }
    }

    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(source);
    if (!match) return getTodayIsoDate();

    let year = Number(match[1]);
    let month = Number(match[2]) + 1;
    const day = Number(match[3]);

    if (month > 12) {
        month = 1;
        year += 1;
    }

    const daysInTargetMonth = new Date(year, month, 0).getDate();
    const clampedDay = Math.min(day, daysInTargetMonth);
    return `${year}-${String(month).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export function getNextMonthIsoDate(): string {
    return addOneMonthIsoDate(getTodayIsoDate());
}

export function getDaysLeft(isoDate: string): number {
    const target = parseCalendarDate(isoDate);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function formatDisplayDate(isoDate: string, lang: 'ru' | 'en'): string {
    const date = parseCalendarDate(isoDate);
    if (Number.isNaN(date.getTime())) return isoDate;
    return date.toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-US', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    });
}

export function formatMonthYearLabel(isoDate: string, lang: 'ru' | 'en'): string {
    const date = parseCalendarDate(isoDate);
    if (Number.isNaN(date.getTime())) return isoDate.slice(0, 7);
    return date.toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-US', {
        month: 'long',
        year: 'numeric',
    });
}
