/**
 * Escapes HTML special characters for Telegram HTML parse_mode.
 */
export function escapeHtml(value: unknown): string {
    return String(value ?? '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
}

/**
 * Truncates text to at most maxUnits UTF-16 code units without splitting a surrogate pair.
 */
export function truncateCodePoints(value: string, maxUnits: number, suffix = ''): string {
    if (value.length <= maxUnits) return value;
    const limit = Math.max(0, maxUnits - suffix.length);
    let end = limit;
    if (end > 0 && end < value.length) {
        const prev = value.charCodeAt(end - 1);
        const curr = value.charCodeAt(end);
        if (prev >= 0xd800 && prev <= 0xdbff && curr >= 0xdc00 && curr <= 0xdfff) {
            end -= 1;
        }
    }
    return value.slice(0, end) + suffix;
}
