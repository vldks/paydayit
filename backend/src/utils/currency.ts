import { db } from '../db';
import { SUPPORTED_CURRENCIES } from './validation';

const API_URL = 'https://open.er-api.com/v6/latest/USD';

export async function syncExchangeRates() {
    console.log('[Currency] Starting exchange rates sync...');
    try {
        const response = await fetch(API_URL, {
            signal: AbortSignal.timeout(10_000),
        });
        if (!response.ok) throw new Error(`API error: ${response.status}`);
        
        const data = await response.json() as any;
        const rates = data.rates;

        if (!rates) throw new Error('Invalid API response: rates not found');

        const client = await db.getClient();
        try {
            await client.query('BEGIN');
            
            for (const code of SUPPORTED_CURRENCIES) {
                const rate = rates[code];
                if (rate) {
                    await client.query(`
                        INSERT INTO exchange_rates (code, rate, updated_at)
                        VALUES ($1, $2, NOW())
                        ON CONFLICT (code) DO UPDATE SET
                            rate = EXCLUDED.rate,
                            updated_at = NOW()
                    `, [code, rate]);
                }
            }
            
            await client.query('COMMIT');
            console.log(`[Currency] Successfully synced ${SUPPORTED_CURRENCIES.length} currencies.`);
        } catch (err) {
            await client.query('ROLLBACK');
            throw err;
        } finally {
            client.release();
        }
    } catch (error: any) {
        console.error('[Currency] Sync failed:', error.message);
    }
}

/**
 * Returns a map of current rates relative to USD
 */
export async function getExchangeRates(): Promise<Record<string, number>> {
    try {
        const res = await db.query('SELECT code, rate FROM exchange_rates');
        const rates: Record<string, number> = {};
        res.rows.forEach((r: any) => {
            rates[r.code] = parseFloat(r.rate);
        });
        // Ensure USD is always 1
        rates['USD'] = 1;
        return rates;
    } catch (e) {
        console.error('[Currency] Failed to fetch rates from DB:', e);
        return { 'USD': 1, 'RUB': 92 }; // Minimal fallback
    }
}
