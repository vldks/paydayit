import dotenv from 'dotenv';
import path from 'node:path';
import { db } from './db';
import { setupBot, syncBotMetadata } from './bot';
import { initNotifications } from './notifications';
import { syncExchangeRates } from './utils/currency';
import cron from 'node-cron';
import { isPlaceholderSecret, resolveWebAppUrl } from './config';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export async function startWorker() {
    const token = process.env.TELEGRAM_BOT_TOKEN?.trim() ?? '';
    if (isPlaceholderSecret(token)) throw new Error('TELEGRAM_BOT_TOKEN is required for the worker');
    process.env.WEBAPP_URL = resolveWebAppUrl(process.env.WEBAPP_URL);
    await db.query('SELECT 1');

    const bot = setupBot(token);
    const notifyTask = initNotifications(bot);

    // Warm currency rates in the background so an external API outage never delays bot startup.
    void syncExchangeRates();
    const currencyTask = cron.schedule('0 */12 * * *', () => void syncExchangeRates(), { timezone: 'UTC' });
    const cleanupTask = cron.schedule(
        '30 3 * * *',
        () =>
            void db
                .querySystem('SELECT worker_cleanup_old_records(90, 365)')
                .catch((err) => console.error('[Cleanup] Retention sweep failed:', err)),
        { timezone: 'UTC' },
    );

    const shutdown = async (signal: string) => {
        console.log(`[Worker] Received ${signal}, shutting down gracefully...`);
        notifyTask.stop();
        currencyTask.stop();
        cleanupTask.stop();
        await bot.stop().catch(() => undefined);
        await db.end().catch(() => undefined);
        process.exit(0);
    };

    process.once('SIGINT', () => void shutdown('SIGINT'));
    process.once('SIGTERM', () => void shutdown('SIGTERM'));

    await syncBotMetadata(bot).catch((err) => console.warn('[Bot] Failed to sync commands/menu button:', err));
    await bot.api.deleteWebhook({ drop_pending_updates: false });
    await bot.start({ allowed_updates: ['message', 'callback_query'] });
}

if (require.main === module) {
    startWorker().catch((error) => {
        console.error(error);
        process.exit(1);
    });
}
