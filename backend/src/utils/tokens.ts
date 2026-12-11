import crypto from 'node:crypto';

export const TOKEN_PREFIX = 'pdit_';
export const TOKEN_SCOPES = ['services:read', 'services:write'] as const;
export type TokenScope = (typeof TOKEN_SCOPES)[number];

/**
 * Generates a high-entropy personal API token and its SHA-256 lookup hash.
 * Only the hash and short non-secret prefix are persisted in PostgreSQL.
 */
export function generateApiToken(): { rawToken: string; tokenPrefix: string; tokenHash: string } {
    const randomPart = crypto.randomBytes(32).toString('base64url');
    const rawToken = `${TOKEN_PREFIX}${randomPart}`;
    const tokenPrefix = rawToken.slice(0, 13);
    const tokenHash = hashApiToken(rawToken);
    return { rawToken, tokenPrefix, tokenHash };
}

/**
 * Computes the hex SHA-256 digest of a bearer API token.
 */
export function hashApiToken(rawToken: string): string {
    return crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex');
}
