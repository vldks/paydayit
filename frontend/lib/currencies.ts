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

export const CURRENCY_SYMBOLS: Record<SupportedCurrency, string> = {
    RUB: '₽',
    USD: '$',
    EUR: '€',
    GBP: '£',
    TRY: '₺',
    KZT: '₸',
    BYN: 'Br',
    AED: 'د.إ',
    CNY: '¥',
    CHF: 'CHF',
    JPY: '¥',
    CAD: 'C$',
    PLN: 'zł',
};

export function formatCurrencyOption(code: SupportedCurrency): string {
    return `${code} (${CURRENCY_SYMBOLS[code]})`;
}
