import cron from 'node-cron';
import { Bot } from 'grammy';
import { db } from './db';
import { getText } from './constants/texts';
import { escapeHtml } from './utils/html';
import { shiftCalendarDate } from './utils/validation';

const NOTIFICATION_DAYS = [30, 7, 1, 0];
const NOTIFICATION_LOCK_KEY = 918273645;
const PER_CHAT_MIN_INTERVAL_MS = 1050;
const GLOBAL_MIN_INTERVAL_MS = 40;

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const getNotificationServiceId = (service: { service_id?: string | null }) => service.service_id ?? null;

export const initNotifications = (bot: Bot) => {
    const task = cron.schedule(
        '0 9 * * *',
        async () => {
            console.log('[Cron] Running daily notifications check...');
            await sendNotifications(bot);
        },
        { timezone: 'UTC' },
    );

    console.log('[Cron] Notification system initialized.');
    return task;
};

export const sendNotifications = async (bot: Bot) => {
    const client = await db.getClient();
    let hasLock = false;
    const chatLastSentAt = new Map<string, number>();
    let globalLastSentAt = 0;

    try {
        if (process.env.MOCK_DB !== 'true') {
            const lock = await client.query('SELECT pg_try_advisory_lock($1) AS acquired', [NOTIFICATION_LOCK_KEY]);
            hasLock = lock.rows[0]?.acquired === true;
            if (!hasLock) return;
        }

        const todayIso = new Date().toISOString().slice(0, 10);
        for (const days of NOTIFICATION_DAYS) {
            const dateStr = shiftCalendarDate(todayIso, { days });
            try {
                const result = await client.query('SELECT * FROM worker_due_services($1)', [dateStr]);
                for (const service of result.rows) {
                    const chatKey = String(service.telegram_id);
                    const now = Date.now();
                    const chatWait = Math.max(0, (chatLastSentAt.get(chatKey) ?? 0) + PER_CHAT_MIN_INTERVAL_MS - now);
                    const globalWait = Math.max(0, globalLastSentAt + GLOBAL_MIN_INTERVAL_MS - now);
                    const waitMs = Math.max(chatWait, globalWait);
                    if (waitMs > 0) await delay(waitMs);

                    const sent = await sendServiceAlert(bot, service, days, dateStr, client);
                    const after = Date.now();
                    globalLastSentAt = after;
                    if (sent) chatLastSentAt.set(chatKey, after);
                }
            } catch (error) {
                console.error(`Error fetching services for day ${days}:`, error);
            }
        }
    } finally {
        if (hasLock) {
            await client.query('SELECT pg_advisory_unlock($1)', [NOTIFICATION_LOCK_KEY]).catch((error: unknown) => {
                console.error('[Cron] Failed to release notification lock:', error);
            });
        }
        client.release();
    }
};

async function sendWithRetry(bot: Bot, telegramId: number | string, text: string, keyboard: any): Promise<boolean> {
    const maxAttempts = 2;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            await bot.api.sendMessage(telegramId, text, {
                parse_mode: 'HTML',
                reply_markup: keyboard,
                link_preview_options: { is_disabled: true },
            });
            return true;
        } catch (error: any) {
            const errorCode = error?.error_code;
            const retryAfter = Number(error?.parameters?.retry_after || 0);
            if (errorCode === 429 && retryAfter > 0 && retryAfter <= 30 && attempt < maxAttempts) {
                await delay((retryAfter + 1) * 1000);
                continue;
            }
            if (errorCode === 403) {
                console.warn(`[Notifications] Bot blocked by user ${telegramId}, skipping retry.`);
            }
            throw error;
        }
    }
    return false;
}

async function sendServiceAlert(
    bot: Bot,
    service: any,
    days: number,
    dueDate: string,
    executor: { query: (text: string, params?: any[]) => Promise<any> } = db,
): Promise<boolean> {
    const { telegram_id, name, url, login, language_code, category } = service;
    const id = getNotificationServiceId(service);
    if (!id) {
        console.error(`Failed to send notification to ${telegram_id}: worker_due_services returned no service_id`);
        return false;
    }

    const suffix = days === 1 ? 'day' : 'days';
    const alertKey = `notifications.alert_${days}_${suffix}`;
    const categoryLabel = getText(language_code, `buttons.type_${category}`) || category;

    const text = getText(language_code, alertKey, {
        name: escapeHtml(name),
        url: escapeHtml(url || '-'),
        login: escapeHtml(login || '-'),
        type: escapeHtml(categoryLabel),
    });

    const keyboard = {
        inline_keyboard: [
            [{ text: getText(language_code, 'buttons.snooze_1_day'), callback_data: `snooze:1:${id}` }],
            [
                { text: getText(language_code, 'buttons.renew_1_month'), callback_data: `renew:1m:${id}` },
                { text: getText(language_code, 'buttons.renew_1_year'), callback_data: `renew:1y:${id}` },
            ],
            [{ text: getText(language_code, 'buttons.main_menu'), callback_data: 'action_main_menu' }],
        ],
    };

    try {
        const reservation = await executor.query(
            'SELECT worker_reserve_delivery($1, $2, $3) AS reserved',
            [id, days, dueDate],
        );
        if (!reservation.rows[0]?.reserved) return false;
        await sendWithRetry(bot, telegram_id, text, keyboard);
        return true;
    } catch (error) {
        await executor.query('SELECT worker_release_delivery($1, $2, $3)', [id, days, dueDate]).catch(() => undefined);
        console.error(`Failed to send notification to ${telegram_id}:`, error);
        return false;
    }
}
