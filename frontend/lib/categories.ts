export const CATEGORY_LIST = [
    'server',
    'domain',
    'saas',
    'ssl',
    'hosting',
    'vpn',
    'ai',
    'other',
] as const;

export const CATEGORY_ICONS: Record<string, string> = {
    server: 'dns',
    vps: 'dns',
    domain: 'language',
    saas: 'cloud',
    ssl: 'verified_user',
    hosting: 'storage',
    vpn: 'shield',
    ai: 'smart_toy',
    other: 'category',
};

export const CATEGORY_COLORS: Record<string, string> = {
    server: 'text-service-vps bg-service-vps/10',
    vps: 'text-service-vps bg-service-vps/10',
    domain: 'text-service-domain bg-service-domain/10',
    saas: 'text-service-saas bg-service-saas/10',
    ssl: 'text-service-other bg-service-other/10',
    hosting: 'text-sky-400 bg-sky-400/10',
    vpn: 'text-blue-400 bg-blue-400/10',
    ai: 'text-primary bg-primary/10',
    other: 'text-slate-400 bg-white/5',
};

export function getCategoryIcon(category?: string): string {
    return CATEGORY_ICONS[(category || 'other').toLowerCase()] || CATEGORY_ICONS.other;
}

export function getCategoryColor(category?: string): string {
    return CATEGORY_COLORS[(category || 'other').toLowerCase()] || CATEGORY_COLORS.other;
}
