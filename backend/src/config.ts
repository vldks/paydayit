const DEV_DEFAULT_WEBAPP_URL = 'http://localhost:3005';

export const isPlaceholderSecret = (value?: string) => {
    if (!value) return true;

    const normalized = value.trim();
    return (
        normalized.length === 0 ||
        normalized.includes('YOUR_') ||
        normalized.includes('PLACEHOLDER')
    );
};

export const resolveWebAppUrl = (rawValue?: string) => {
    const isProduction = process.env.NODE_ENV === 'production';
    const value = rawValue?.trim();

    if (!value) {
        if (isProduction) {
            throw new Error('WEBAPP_URL must be set to a public HTTPS URL in production');
        }
        return DEV_DEFAULT_WEBAPP_URL;
    }

    let parsed: URL;
    try {
        parsed = new URL(value);
    } catch {
        if (isProduction) {
            throw new Error(`Invalid WEBAPP_URL: ${value}`);
        }
        return DEV_DEFAULT_WEBAPP_URL;
    }

    const isLocalhost = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    if (isProduction && (parsed.protocol !== 'https:' || isLocalhost)) {
        throw new Error('WEBAPP_URL must be a public HTTPS URL in production');
    }

    return parsed.toString().replace(/\/$/, '');
};

