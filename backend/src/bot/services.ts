import { Bot, Context, InlineKeyboard } from 'grammy';
import { db } from '../db';
import { getText } from '../constants/texts';
import { resolveWebAppUrl } from '../config';
import { trackEvent } from '../utils/analytics';
import { escapeHtml } from '../utils/html';
import { shiftCalendarDate, uuidSchema } from '../utils/validation';
import { LIST_PAGE_SIZE, resolveLang, safeAnswerCallback, safeEditOrReply } from './session';

const CATEGORY_EMOJIS: Record<string, string> = {
    server: '🖥',
    domain: '🌐',
    saas: '📦',
    ssl: '🔒',
    hosting: '🗄',
    vpn: '🛡',
    ai: '🤖',
    other: '📁',
};

export function registerServiceHandlers(bot: Bot) {
    const startListFlow = async (ctx: Context, showArchived = false, page = 0) => {
        if (ctx.chat?.type !== 'private') return;
        const lang = resolveLang(ctx);
        try {
            const userRes = await db.query('SELECT id, primary_currency FROM users WHERE telegram_id = $1', [ctx.from?.id]);
            if (!userRes.rows[0]) return;
            const servicesRes = await db.query(
                'SELECT id, name, category, end_date, archived_at FROM services WHERE user_id = $1 ORDER BY end_date ASC',
                [userRes.rows[0].id],
            );

            const activeRows = servicesRes.rows.filter((s: any) => !s.archived_at);
            const archivedRows = servicesRes.rows.filter((s: any) => Boolean(s.archived_at));
            const rows = showArchived ? archivedRows : activeRows;

            if (rows.length === 0) {
                const emptyMsg = getText(lang, showArchived ? 'messages.archive_empty' : 'messages.list_empty');
                const emptyKb = new InlineKeyboard();
                if (showArchived) {
                    emptyKb.text(getText(lang, 'buttons.back_to_active'), 'action_list').row();
                } else {
                    emptyKb.text(getText(lang, 'buttons.add_service'), 'action_add').row();
                    if (archivedRows.length > 0) {
                        emptyKb.text(getText(lang, 'buttons.view_archive', { count: String(archivedRows.length) }), 'action_archive:0').row();
                    }
                }
                emptyKb.text(getText(lang, 'buttons.main_menu'), 'action_main_menu');
                await safeEditOrReply(ctx, emptyMsg, { reply_markup: emptyKb, parse_mode: 'HTML' });
                return;
            }

            const totalPages = Math.max(1, Math.ceil(rows.length / LIST_PAGE_SIZE));
            const safePage = Math.max(0, Math.min(page, totalPages - 1));
            const pageItems = rows.slice(safePage * LIST_PAGE_SIZE, (safePage + 1) * LIST_PAGE_SIZE);

            const kb = new InlineKeyboard();
            pageItems.forEach((s: any, i: number) => {
                const emoji = CATEGORY_EMOJIS[s.category] || '📁';
                kb.text(`${emoji} ${s.name}`, `view_svc:${s.id}`);
                if (i % 2 !== 0) kb.row();
            });
            if (pageItems.length % 2 !== 0) kb.row();

            if (totalPages > 1) {
                const prefix = showArchived ? 'action_archive' : 'action_list_p';
                if (safePage > 0) kb.text(getText(lang, 'buttons.prev_page'), `${prefix}:${safePage - 1}`);
                if (safePage + 1 < totalPages) kb.text(getText(lang, 'buttons.next_page'), `${prefix}:${safePage + 1}`);
                kb.row();
            }

            if (showArchived) {
                kb.text(getText(lang, 'buttons.back_to_active'), 'action_list').row();
            } else {
                kb.text(getText(lang, 'buttons.add_service'), 'action_add');
                if (archivedRows.length > 0) {
                    kb.text(getText(lang, 'buttons.view_archive', { count: String(archivedRows.length) }), 'action_archive:0');
                }
                kb.row();
            }
            kb.text(getText(lang, 'buttons.main_menu'), 'action_main_menu');

            const header = getText(lang, showArchived ? 'messages.archive_header' : 'messages.list_header');
            const pageSuffix = totalPages > 1 ? ` (${safePage + 1}/${totalPages})` : '';
            await safeEditOrReply(ctx, `${header}${pageSuffix}`, { reply_markup: kb, parse_mode: 'HTML' });
        } catch (e) {
            console.error('StartListFlow error:', e);
        }
    };

    bot.command('list', (ctx) => startListFlow(ctx, false, 0));
    bot.callbackQuery('action_list', async (ctx) => {
        const userRes = await db.query('SELECT id FROM users WHERE telegram_id = $1', [ctx.from?.id]);
        if (userRes.rows[0]) await trackEvent(userRes.rows[0].id, 'bot_action_list');
        await safeAnswerCallback(ctx);
        await startListFlow(ctx, false, 0);
    });
    bot.callbackQuery(/^action_list_p:(\d+)$/, async (ctx) => {
        await safeAnswerCallback(ctx);
        await startListFlow(ctx, false, parseInt(ctx.match[1], 10));
    });
    bot.callbackQuery(/^action_archive:(\d+)$/, async (ctx) => {
        await safeAnswerCallback(ctx);
        await startListFlow(ctx, true, parseInt(ctx.match[1], 10));
    });

    bot.callbackQuery(/^view_svc:(.+)$/, async (ctx) => {
        const serviceId = ctx.match[1];
        const lang = resolveLang(ctx);
        if (!uuidSchema.safeParse(serviceId).success) {
            await safeAnswerCallback(ctx, getText(lang, 'messages.not_found'));
            return;
        }

        try {
            const res = await db.query(
                `
                    SELECT s.*, u.primary_currency
                    FROM services s
                    JOIN users u ON u.id = s.user_id
                    WHERE s.id = $1 AND u.telegram_id = $2
                `,
                [serviceId, ctx.from?.id],
            );
            if (!res.rows[0]) {
                await safeAnswerCallback(ctx, getText(lang, 'messages.not_found'));
                return;
            }

            const s = res.rows[0];
            const dStr = s.end_date instanceof Date ? s.end_date.toISOString().split('T')[0] : String(s.end_date).slice(0, 10);
            const todayIso = new Date().toISOString().slice(0, 10);
            const daysLeft = Math.ceil((Date.parse(`${dStr}T00:00:00Z`) - Date.parse(`${todayIso}T00:00:00Z`)) / (1000 * 3600 * 24));
            const parts = dStr.split('-');
            const dd = `${parts[2]}.${parts[1]}.${parts[0]}`;

            const typeLabel = getText(lang, `buttons.type_${s.category}`);
            const daysLabel = getText(lang, 'common.days');
            const priceStr = Number(s.price) > 0 ? `${s.price} ${s.currency}` : '-';

            const archivedPrefix = s.archived_at ? `<i>${escapeHtml(getText(lang, 'messages.archived_badge'))}</i>\n` : '';
            const msg = archivedPrefix + getText(lang, 'messages.service_card', {
                name: escapeHtml(s.name),
                type: escapeHtml(typeLabel),
                end_date: escapeHtml(dd),
                days_left: escapeHtml(`${daysLeft} ${daysLabel}`),
                price: escapeHtml(priceStr),
                url: escapeHtml(s.url || '-'),
                login: escapeHtml(s.login || '-'),
            });

            const kb = new InlineKeyboard();
            if (s.archived_at) {
                kb.text(getText(lang, 'buttons.unarchive'), `unarchive_svc:${s.id}`)
                    .text(getText(lang, 'buttons.delete'), `confirm_del:${s.id}`)
                    .row()
                    .text(getText(lang, 'buttons.back'), 'action_archive:0');
            } else {
                kb.text(getText(lang, 'buttons.edit'), `edit_svc:${s.id}`)
                    .text(getText(lang, 'buttons.archive'), `archive_svc:${s.id}`)
                    .row()
                    .text(getText(lang, 'buttons.delete'), `confirm_del:${s.id}`)
                    .text(getText(lang, 'buttons.back'), 'action_list');
            }

            await safeEditOrReply(ctx, msg, { reply_markup: kb, parse_mode: 'HTML' });
            await safeAnswerCallback(ctx);
        } catch (e) {
            console.error(e);
            await safeAnswerCallback(ctx, getText(lang, 'messages.error_generic'));
        }
    });

    bot.callbackQuery(/^archive_svc:(.+)$/, async (ctx) => {
        const serviceId = ctx.match[1];
        const lang = resolveLang(ctx);
        if (!uuidSchema.safeParse(serviceId).success) {
            await safeAnswerCallback(ctx, getText(lang, 'messages.not_found'));
            return;
        }
        try {
            const res = await db.query(
                `
                    UPDATE services
                    SET archived_at = COALESCE(archived_at, NOW()), updated_at = NOW()
                    WHERE id = $1 AND user_id = (SELECT id FROM users WHERE telegram_id = $2)
                    RETURNING name
                `,
                [serviceId, ctx.from?.id],
            );
            if (!res.rows[0]) {
                await safeAnswerCallback(ctx, getText(lang, 'messages.not_found'));
                return;
            }
            await safeAnswerCallback(ctx, getText(lang, 'messages.archived_toast', { name: res.rows[0].name }));
            await startListFlow(ctx, false, 0);
        } catch (e) {
            console.error(e);
            await safeAnswerCallback(ctx, getText(lang, 'messages.error_generic'));
        }
    });

    bot.callbackQuery(/^unarchive_svc:(.+)$/, async (ctx) => {
        const serviceId = ctx.match[1];
        const lang = resolveLang(ctx);
        if (!uuidSchema.safeParse(serviceId).success) {
            await safeAnswerCallback(ctx, getText(lang, 'messages.not_found'));
            return;
        }
        try {
            const res = await db.query(
                `
                    UPDATE services
                    SET archived_at = NULL, updated_at = NOW()
                    WHERE id = $1 AND user_id = (SELECT id FROM users WHERE telegram_id = $2)
                    RETURNING name
                `,
                [serviceId, ctx.from?.id],
            );
            if (!res.rows[0]) {
                await safeAnswerCallback(ctx, getText(lang, 'messages.not_found'));
                return;
            }
            await safeAnswerCallback(ctx, getText(lang, 'messages.unarchived_toast', { name: res.rows[0].name }));
            await startListFlow(ctx, true, 0);
        } catch (e) {
            console.error(e);
            await safeAnswerCallback(ctx, getText(lang, 'messages.error_generic'));
        }
    });

    bot.callbackQuery(/^confirm_del:(.+)$/, async (ctx) => {
        const serviceId = ctx.match[1];
        const lang = resolveLang(ctx);
        if (!uuidSchema.safeParse(serviceId).success) {
            await safeAnswerCallback(ctx, getText(lang, 'messages.not_found'));
            return;
        }
        const kb = new InlineKeyboard()
            .text(getText(lang, 'buttons.confirm_delete'), `delete_svc:${serviceId}`)
            .text(getText(lang, 'buttons.cancel'), `view_svc:${serviceId}`);

        await safeAnswerCallback(ctx);
        await safeEditOrReply(ctx, getText(lang, 'messages.confirm_delete_msg'), { reply_markup: kb });
    });

    bot.callbackQuery(/^delete_svc:(.+)$/, async (ctx) => {
        const serviceId = ctx.match[1];
        const lang = resolveLang(ctx);
        if (!uuidSchema.safeParse(serviceId).success) {
            await safeAnswerCallback(ctx, getText(lang, 'messages.not_found'));
            return;
        }
        try {
            const res = await db.query(
                `
                    DELETE FROM services
                    WHERE id = $1 AND user_id = (SELECT id FROM users WHERE telegram_id = $2)
                    RETURNING name
                `,
                [serviceId, ctx.from?.id],
            );
            await safeAnswerCallback(ctx, getText(lang, 'messages.deleted_toast', { name: res.rows[0]?.name || '' }));
            await startListFlow(ctx, false, 0);
        } catch (e) {
            console.error(e);
            await safeAnswerCallback(ctx, getText(lang, 'messages.error_generic'));
        }
    });

    bot.callbackQuery(/^edit_svc:(.+)$/, async (ctx) => {
        const lang = resolveLang(ctx);
        await safeAnswerCallback(ctx);
        await ctx.reply(getText(lang, 'messages.edit_via_app'), {
            reply_markup: {
                inline_keyboard: [
                    [
                        {
                            text: getText(lang, 'buttons.open_app'),
                            web_app: { url: resolveWebAppUrl(process.env.WEBAPP_URL) },
                        },
                    ],
                    [{ text: getText(lang, 'buttons.main_menu'), callback_data: 'action_main_menu' }],
                ],
            },
        });
    });

    bot.callbackQuery(/^snooze:(\d+):(.+)$/, async (ctx) => {
        const days = parseInt(ctx.match[1], 10);
        const serviceId = ctx.match[2];
        const lang = resolveLang(ctx);
        if (!uuidSchema.safeParse(serviceId).success || !Number.isFinite(days) || days < 1 || days > 30) {
            await safeAnswerCallback(ctx, getText(lang, 'messages.not_found'));
            return;
        }
        try {
            const res = await db.query(
                `
                    SELECT s.* FROM services s
                    JOIN users u ON u.id = s.user_id
                    WHERE s.id = $1 AND u.telegram_id = $2
                `,
                [serviceId, ctx.from?.id],
            );
            if (!res.rows[0]) {
                await safeAnswerCallback(ctx, getText(lang, 'messages.not_found'));
                return;
            }
            const service = res.rows[0];
            const newDateStr = shiftCalendarDate(service.end_date, { days });
            await db.query(
                `
                    UPDATE services
                    SET end_date = $1
                    WHERE id = $2 AND user_id = (SELECT id FROM users WHERE telegram_id = $3)
                `,
                [newDateStr, serviceId, ctx.from?.id],
            );
            await safeAnswerCallback(ctx, getText(lang, 'notifications.snoozed'));
            await safeEditOrReply(
                ctx,
                `✅ ${getText(lang, 'notifications.snoozed')}\n\n<b>${escapeHtml(service.name)}</b>: ${newDateStr}`,
                {
                    parse_mode: 'HTML',
                    reply_markup: new InlineKeyboard().text(getText(lang, 'buttons.main_menu'), 'action_main_menu'),
                },
            );
        } catch (error) {
            console.error('Snooze error:', error);
            await safeAnswerCallback(ctx, getText(lang, 'messages.error_generic'));
        }
    });

    bot.callbackQuery(/^renew:(1m|1y):(.+)$/, async (ctx) => {
        const period = ctx.match[1];
        const serviceId = ctx.match[2];
        const lang = resolveLang(ctx);
        if (!uuidSchema.safeParse(serviceId).success) {
            await safeAnswerCallback(ctx, getText(lang, 'messages.not_found'));
            return;
        }
        try {
            const res = await db.query(
                `
                    SELECT s.* FROM services s
                    JOIN users u ON u.id = s.user_id
                    WHERE s.id = $1 AND u.telegram_id = $2
                `,
                [serviceId, ctx.from?.id],
            );
            if (!res.rows[0]) {
                await safeAnswerCallback(ctx, getText(lang, 'messages.not_found'));
                return;
            }
            const service = res.rows[0];
            const newDateStr = shiftCalendarDate(
                service.end_date,
                period === '1m' ? { months: 1 } : { years: 1 },
            );
            await db.query(
                `
                    UPDATE services
                    SET end_date = $1
                    WHERE id = $2 AND user_id = (SELECT id FROM users WHERE telegram_id = $3)
                `,
                [newDateStr, serviceId, ctx.from?.id],
            );
            await safeAnswerCallback(ctx, getText(lang, 'notifications.renewed_toast', { name: service.name }));
            await safeEditOrReply(
                ctx,
                `✅ ${getText(lang, 'notifications.renewed', { name: escapeHtml(service.name) })}\n\n<b>${escapeHtml(service.name)}</b>: ${newDateStr}`,
                {
                    parse_mode: 'HTML',
                    reply_markup: new InlineKeyboard().text(getText(lang, 'buttons.main_menu'), 'action_main_menu'),
                },
            );
        } catch (error) {
            console.error('Renew error:', error);
            await safeAnswerCallback(ctx, getText(lang, 'messages.error_generic'));
        }
    });
}
