export interface DomainInfo {
    domain: string;
    expirationDate: string | null;
    registrar: string | null;
    success: boolean;
    error?: string;
}

import { execFile } from 'child_process';
import { promisify } from 'util';
import { domainToASCII } from 'node:url';

const execFileAsync = promisify(execFile);
const LOOKUP_TIMEOUT_MS = Number(process.env.DOMAIN_LOOKUP_TIMEOUT_MS || 8000);
const LOOKUP_CONCURRENCY = Math.max(1, Math.min(5, Number(process.env.DOMAIN_LOOKUP_CONCURRENCY || 3)));
const ASCII_DOMAIN_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$/;

export function normalizeLookupDomain(domain: string): string | null {
    const cleaned = domain.trim().toLowerCase().replace(/\.$/, '');
    if (!cleaned || cleaned.length > 253) return null;
    const ascii = domainToASCII(cleaned);
    if (!ascii || !ASCII_DOMAIN_RE.test(ascii)) return null;
    return ascii;
}

export async function lookupDomain(domain: string): Promise<DomainInfo> {
    const cleanDomain = domain.trim().toLowerCase().replace(/\.$/, '');
    const asciiDomain = normalizeLookupDomain(cleanDomain);
    if (!asciiDomain) {
        return { domain: cleanDomain, expirationDate: null, registrar: null, success: false, error: 'Invalid domain format' };
    }

    // Special handling for RU/SU/RF zones via system WHOIS
    if (cleanDomain.endsWith('.ru') || cleanDomain.endsWith('.su') || cleanDomain.endsWith('.рф') || asciiDomain.endsWith('.xn--p1ai')) {
        return lookupWhoisRU(cleanDomain, asciiDomain);
    }

    // Default: use global rdap.org
    const url = `https://rdap.org/domain/${encodeURIComponent(asciiDomain)}`;

    try {
        const response = await fetch(url, {
            headers: {
                'Accept': 'application/rdap+json, application/json',
                'User-Agent': 'PayDayIT-Bot/1.0'
            },
            signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
        });

        if (response.status === 404) {
            return { domain: cleanDomain, expirationDate: null, registrar: null, success: false, error: 'Domain not found' };
        }

        if (!response.ok) {
            return { domain: cleanDomain, expirationDate: null, registrar: null, success: false, error: `RDAP error: ${response.status}` };
        }

        const data = await response.json() as any;
        return parseRdapData(cleanDomain, data);

    } catch (error: any) {
        console.error(`RDAP Lookup error for ${domain}:`, error.message);
        return {
            domain: cleanDomain,
            expirationDate: null,
            registrar: null,
            success: false,
            error: error.message
        };
    }
}

async function lookupWhoisRU(displayDomain: string, asciiDomain: string): Promise<DomainInfo> {
    try {
        if (!ASCII_DOMAIN_RE.test(asciiDomain)) {
            throw new Error('Invalid domain format');
        }
        // Run system whois command safely using validated ASCII/punycode domain
        const { stdout } = await execFileAsync('whois', [asciiDomain], { timeout: LOOKUP_TIMEOUT_MS, maxBuffer: 256 * 1024 });
        
        // Parsing logic for TCI format (RU/SU/RF)
        // Date format example: paid-till: 2026-03-26T13:42:19Z
        const paidTillMatch = stdout.match(/paid-till:\s*([\d-]+)/i);
        const registrarMatch = stdout.match(/registrar:\s*([^\n\r]+)/i);

        const expirationDate = paidTillMatch ? paidTillMatch[1] : null;
        const registrar = registrarMatch ? registrarMatch[1].trim() : null;

        return {
            domain: displayDomain,
            expirationDate,
            registrar,
            success: !!expirationDate
        };
    } catch (error: any) {
        console.error(`WHOIS Lookup error for ${displayDomain}:`, error.message);
        return { domain: displayDomain, expirationDate: null, registrar: null, success: false, error: 'WHOIS failed' };
    }
}

function parseRdapData(domain: string, data: any): DomainInfo {
    // 1. Find Expiration Date
    let expirationDate: string | null = null;
    if (data.events && Array.isArray(data.events)) {
        const expEvent = data.events.find((e: any) => 
            e.eventAction === 'expiration' || 
            e.eventAction === 'registration expiration'
        );
        if (expEvent && expEvent.eventDate) {
            expirationDate = expEvent.eventDate.split('T')[0];
        }
    }

    // 2. Find Registrar
    let registrar: string | null = null;
    if (data.entities && Array.isArray(data.entities)) {
        const registrarEntity = data.entities.find((e: any) => 
            e.roles && e.roles.includes('registrar')
        );
        
        if (registrarEntity) {
            if (registrarEntity.vcardArray && registrarEntity.vcardArray[1]) {
                const fn = registrarEntity.vcardArray[1].find((prop: any) => prop[0] === 'fn');
                if (fn && fn[3]) registrar = fn[3];
            }
            if (!registrar) registrar = registrarEntity.handle || null;
        }
    }

    return {
        domain,
        expirationDate,
        registrar,
        success: !!expirationDate
    };
}

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export async function bulkLookupDomains(domains: string[]): Promise<DomainInfo[]> {
    // Limit to 20 domains at once to provide good UX without risking registry bans
    const limitedDomains = domains.slice(0, 20);
    const results = new Array<DomainInfo>(limitedDomains.length);
    let cursor = 0;
    await Promise.all(Array.from({ length: Math.min(LOOKUP_CONCURRENCY, limitedDomains.length) }, async () => {
        while (cursor < limitedDomains.length) {
            const index = cursor++;
            results[index] = await lookupDomain(limitedDomains[index]);
            // Registry-friendly spacing is retained per worker, without making the request fully serial.
            if (cursor < limitedDomains.length) await delay(250);
        }
    }));
    return results;
}
