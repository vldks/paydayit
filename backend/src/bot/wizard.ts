import { Bot, Context, InlineKeyboard } from 'grammy';
import { db } from '../db';
import { getText } from '../constants/texts';
import { bulkLookupDomains, normalizeLookupDomain } from '../utils/rdap';
import { syncDomainBulkServices } from '../services/domain-bulk-sync';
import {
    buildDomainPreview,
    formatDomainPreviewLine,
    loadDomainServicesForTelegramUser,
} from '../utils/domain-preview';
import { trackEvent } from '../utils/analytics';
import { escapeHtml, truncateCodePoints } from '../utils/html';
import {
    isValidCalendarDate,
    SERVICE_CATEGORIES,
    SUPPORTED_CURRENCIES,
} from '../utils/validation';
import {
    BotSession,
    clearSession,
    getMainMenuKeyboard,
    getSession,
    resolveLang,
    safeAnswerCallback,
    safeEditOrReply,
    setSession,
} from './session';

export function registerWizardAndMessageHandlers(bot: Bot) {
    const finishWizard = async (ctx: Context, session: BotSession, lang: string) => {
        try {
            if (!ctx.from) return;
            const userRes = await db.query('SELECT id FROM users WHERE telegram_id = $1', [ctx.from.id]);
            if (userRes.rows[0]) {
                const userId = userRes.rows[0].id;
                await db.query(
                    `
                        INSERT INTO services (user_id, category, name, end_date, url, login, price, currency)
                        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                    `,
                    [
                        userId,
                        session.category || 'other',
                        session.name,
                        session.date,
                        session.url || null,
                        session.login || null,
                        session.price || 0,
                        session.currency || 'RUB',
                    ],
                );
                await ctx.reply(getText(lang, 'wizard.success_add', { name: escapeHtml(session.name || '') }), {
                    parse_mode: 'HTML',
                    reply_markup: getMainMenuKeyboard(lang),
                });
            }
        } catch (e) {
            console.error(e);
            await ctx.reply(getText(lang, 'messages.error_generic'), {
                reply_markup: getMainMenuKeyboard(lang),
                parse_mode: 'HTML',
            });
        }
        clearSession(ctx.from?.id);
    };

    const startAddFlow = async (ctx: Context) => {
        if (ctx.chat?.type !== 'private') return;
        const lang = resolveLang(ctx);
        const kb = new InlineKeyboard()
            .text(getText(lang, 'buttons.type_server'), 'add_cat:server').text(getText(lang, 'buttons.type_domain'), 'add_cat:domain').row()
            .text(getText(lang, 'buttons.type_saas'), 'add_cat:saas').text(getText(lang, 'buttons.type_ai'), 'add_cat:ai').row()
            .text(getText(lang, 'buttons.type_ssl'), 'add_cat:ssl').text(getText(lang, 'buttons.type_hosting'), 'add_cat:hosting').row()
            .text(getText(lang, 'buttons.type_vpn'), 'add_cat:vpn').text(getText(lang, 'buttons.type_other'), 'add_cat:other').row()
            .text(getText(lang, 'buttons.cancel'), 'action_main_menu');

        await safeEditOrReply(ctx, getText(lang, 'wizard.ask_type'), { reply_markup: kb, parse_mode: 'HTML' });
    };

    bot.command('add', startAddFlow);
    bot.callbackQuery('action_add', async (ctx) => {
        await safeAnswerCallback(ctx);
        await startAddFlow(ctx);
    });

    bot.callbackQuery(/^add_cat:(.+)$/, async (ctx) => {
        const category = ctx.match[1];
        const lang = resolveLang(ctx);
        if (!SERVICE_CATEGORIES.includes(category as any)) {
            await safeAnswerCallback(ctx, getText(lang, 'messages.error_generic'));
            return;
        }
        await safeAnswerCallback(ctx);

        if (category === 'domain') {
            if (ctx.from?.id) setSession(ctx.from.id, { step: 'DOMAIN_INPUT', category });
            const kb = new InlineKeyboard().text(getText(lang, 'buttons.cancel'), 'action_main_menu');
            await safeEditOrReply(ctx, getText(lang, 'wizard.ask_domains'), { reply_markup: kb, parse_mode: 'HTML' });
            return;
        }

        if (ctx.from?.id) setSession(ctx.from.id, { step: 'NAME', category });
        const kb = new InlineKeyboard().text(getText(lang, 'buttons.cancel'), 'action_main_menu');
        const text = getText(lang, 'wizard.ask_name') + getText(lang, 'wizard.cancel_hint');
        await safeEditOrReply(ctx, text, { reply_markup: kb, parse_mode: 'HTML' });
    });

    bot.callbackQuery('bulk_confirm', async (ctx) => {
        const lang = resolveLang(ctx);
        const session = getSession(ctx.from?.id);
        if (!session || !session.pendingServices) {
            await safeAnswerCallback(ctx, getText(lang, 'messages.session_expired'));
            return;
        }

        await safeAnswerCallback(ctx);
        try {
            const userRes = await db.query('SELECT id FROM users WHERE telegram_id = $1', [ctx.from?.id]);
            if (userRes.rows[0]) {
                const userId = userRes.rows[0].id;
                const results = await syncDomainBulkServices(
                    userId,
                    session.pendingServices.map((service: any) => ({
                        name: service.name,
                        end_date: service.end_date,
                        url: service.url,
                        login: service.login,
                        price: service.price,
                        currency: service.currency,
                    })),
                );

                await trackEvent(userId, 'service_bulk_add', {
                    created: results.created,
                    updated: results.updated,
                    unchanged: results.unchanged,
                });

                const summary = getText(lang, 'messages.bulk_summary', {
                    created: String(results.created),
                    updated: String(results.updated),
                    unchanged: String(results.unchanged),
                });

                await ctx.reply(summary, { reply_markup: getMainMenuKeyboard(lang) });
            }
        } catch (e) {
            console.error(e);
            await ctx.reply(getText(lang, 'messages.error_generic'), { reply_markup: getMainMenuKeyboard(lang) });
        }
        clearSession(ctx.from?.id);
    });

    // Support Routing (Admin Chat <-> Private User)
    bot.on('message', async (ctx, next) => {
        const supportChatId = process.env.SUPPORT_CHAT_ID;

        if (supportChatId && ctx.chat?.id.toString() === supportChatId) {
            if (ctx.message.reply_to_message) {
                const replyText = ctx.message.reply_to_message.text || ctx.message.reply_to_message.caption;
                if (replyText) {
                    const match = replyText.match(/ID:\s*(\d+)/);
                    if (match) {
                        const userId = parseInt(match[1], 10);
                        try {
                            const userRes = await db.querySystem('SELECT worker_user_language($1) AS lang', [userId]);
                            const lang = userRes.rows[0]?.lang === 'ru' ? 'ru' : 'en';

                            const kb = new InlineKeyboard()
                                .text(getText(lang, 'buttons.support_reply'), 'action_support')
                                .text(getText(lang, 'buttons.support_end'), 'action_end_support');

                            if (ctx.message.text) {
                                const combined = `${getText(lang, 'messages.support_reply_label')}\n\n${ctx.message.text}`;
                                await ctx.api.sendMessage(userId, truncateCodePoints(combined, 4096), {
                                    reply_markup: kb,
                                    link_preview_options: { is_disabled: true },
                                });
                            } else {
                                await ctx.api.sendMessage(userId, getText(lang, 'messages.support_reply_label'));
                                await ctx.copyMessage(userId, { reply_markup: kb });
                            }
                        } catch (e) {
                            console.error('Failed to route admin reply to user:', e);
                            await ctx.reply('❌ Ошибка: не удалось доставить сообщение пользователю.');
                        }
                    }
                }
            }
            return;
        }

        if (ctx.chat?.type === 'private' && ctx.from) {
            const session = getSession(ctx.from.id);
            if (session && session.step === 'SUPPORT_ACTIVE') {
                const lang = resolveLang(ctx);
                if (!supportChatId) {
                    await ctx.reply(getText(lang, 'messages.support_unavailable'), {
                        reply_markup: getMainMenuKeyboard(lang),
                    });
                    clearSession(ctx.from.id);
                    return;
                }

                const name = ctx.from.first_name + (ctx.from.last_name ? ` ${ctx.from.last_name}` : '');
                const username = ctx.from.username ? `@${ctx.from.username}` : 'no username';
                const headerText = `📩 Новое обращение\nИмя: ${name} (${username})\nID: ${ctx.from.id}\n-----------------\n`;

                try {
                    if (ctx.message.text) {
                        const payload = truncateCodePoints(headerText + ctx.message.text, 4096, '...');
                        await ctx.api.sendMessage(supportChatId, payload, { link_preview_options: { is_disabled: true } });
                    } else {
                        const originalCaption = ctx.message.caption || '';
                        const newCaption = truncateCodePoints(headerText + originalCaption, 1024, '...');
                        await ctx.copyMessage(supportChatId, { caption: newCaption });
                    }

                    const kb = new InlineKeyboard().text(getText(lang, 'buttons.support_end'), 'action_end_support');
                    await ctx.reply(getText(lang, 'messages.support_sent'), { reply_markup: kb, parse_mode: 'HTML' });
                } catch (e) {
                    console.error('Failed to forward user message to admin:', e);
                    await ctx.reply(getText(lang, 'messages.support_send_failed'));
                }
                return;
            }
        }

        await next();
    });

    // Native wizard text handler
    bot.on('message:text', async (ctx) => {
        if (!ctx.from || ctx.chat?.type !== 'private') return;
        const session = getSession(ctx.from.id);
        if (!session) return;
        const lang = resolveLang(ctx);
        const cancelKb = new InlineKeyboard().text(getText(lang, 'buttons.cancel'), 'action_main_menu');

        if (session.step === 'DOMAIN_INPUT') {
            const text = ctx.message.text;
            const domainRegex = /(?:[a-z0-9а-яё](?:[a-z0-9а-яё-]{0,61}[a-z0-9а-яё])?\.)+[a-zа-яё]{2,}/gi;
            const matches = text.match(domainRegex);

            if (!matches || matches.length === 0) {
                await ctx.reply(getText(lang, 'messages.no_domains_found'), { reply_markup: cancelKb });
                return;
            }

            const domains = Array.from(new Set(matches.map((d) => d.toLowerCase())))
                .filter((d) => Boolean(normalizeLookupDomain(d)))
                .slice(0, 20);
            if (domains.length === 0) {
                await ctx.reply(getText(lang, 'messages.no_domains_found'), { reply_markup: cancelKb });
                return;
            }

            const loadingMsg = await ctx.reply(getText(lang, 'messages.searching_domains'));
            const results = await bulkLookupDomains(domains);
            const existingServices = await loadDomainServicesForTelegramUser(ctx.from.id, db.query.bind(db));
            const preview = buildDomainPreview(existingServices, results);

            let summary = getText(lang, 'messages.domain_results_header');
            const validServices: any[] = [];

            preview.forEach((item) => {
                summary += `${formatDomainPreviewLine(item, lang)}\n`;
                if (item.success && item.expirationDate) {
                    validServices.push({
                        name: item.domain,
                        end_date: item.expirationDate,
                        url: item.registrar || 'RDAP',
                        login: '',
                        category: 'domain',
                        price: 0,
                        currency: 'RUB',
                    });
                }
            });

            await ctx.api.deleteMessage(ctx.chat.id, loadingMsg.message_id).catch(() => undefined);
            const safeSummary = truncateCodePoints(summary, 4096);

            if (validServices.length > 0) {
                session.pendingServices = validServices;
                session.updatedAt = Date.now();
                const kb = new InlineKeyboard()
                    .text(getText(lang, 'buttons.add_found'), 'bulk_confirm')
                    .row()
                    .text(getText(lang, 'buttons.cancel'), 'action_main_menu');
                await ctx.reply(safeSummary, {
                    reply_markup: kb,
                    parse_mode: 'HTML',
                    link_preview_options: { is_disabled: true },
                });
            } else {
                await ctx.reply(safeSummary, {
                    reply_markup: cancelKb,
                    parse_mode: 'HTML',
                    link_preview_options: { is_disabled: true },
                });
            }
            return;
        }

        if (session.step === 'NAME') {
            const name = ctx.message.text.trim();
            if (!name || name.length > 255) {
                await ctx.reply(getText(lang, 'wizard.ask_name') + getText(lang, 'wizard.cancel_hint'), {
                    reply_markup: cancelKb,
                    parse_mode: 'HTML',
                });
                return;
            }
            session.name = name;
            session.step = 'DATE';
            session.updatedAt = Date.now();
            await ctx.reply(getText(lang, 'wizard.ask_date') + getText(lang, 'wizard.cancel_hint'), {
                reply_markup: cancelKb,
                parse_mode: 'HTML',
            });
            return;
        }

        if (session.step === 'DATE') {
            const rawDate = ctx.message.text.trim();
            const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(rawDate);
            const formatted = match ? `${match[3]}-${match[2]}-${match[1]}` : '';
            if (!match || !isValidCalendarDate(formatted)) {
                await ctx.reply(getText(lang, 'wizard.error_date_format'), {
                    reply_markup: cancelKb,
                    parse_mode: 'HTML',
                });
                return;
            }
            session.date = formatted;
            session.step = 'URL';
            session.updatedAt = Date.now();
            const kb = new InlineKeyboard()
                .text(getText(lang, 'buttons.skip'), 'wizard_skip:url')
                .row()
                .text(getText(lang, 'buttons.cancel'), 'action_main_menu');
            await ctx.reply(getText(lang, 'wizard.ask_url'), { reply_markup: kb, parse_mode: 'HTML' });
            return;
        }

        if (session.step === 'URL') {
            session.url = ctx.message.text.trim().slice(0, 2000);
            session.step = 'LOGIN';
            session.updatedAt = Date.now();
            const kb = new InlineKeyboard()
                .text(getText(lang, 'buttons.skip'), 'wizard_skip:login')
                .row()
                .text(getText(lang, 'buttons.cancel'), 'action_main_menu');
            await ctx.reply(getText(lang, 'wizard.ask_login'), { reply_markup: kb, parse_mode: 'HTML' });
            return;
        }

        if (session.step === 'LOGIN') {
            session.login = ctx.message.text.trim().slice(0, 255);
            session.step = 'PRICE';
            session.updatedAt = Date.now();
            const kb = new InlineKeyboard()
                .text(getText(lang, 'buttons.skip'), 'wizard_skip:price')
                .row()
                .text(getText(lang, 'buttons.cancel'), 'action_main_menu');
            await ctx.reply(getText(lang, 'wizard.ask_price'), { reply_markup: kb, parse_mode: 'HTML' });
            return;
        }

        if (session.step === 'PRICE') {
            const input = ctx.message.text.toLowerCase();
            const amount = parseFloat(input.replace(',', '.'));
            let currency = 'RUB';
            let matchedCurrency = false;

            SUPPORTED_CURRENCIES.forEach((c) => {
                if (input.includes(c.toLowerCase())) {
                    currency = c;
                    matchedCurrency = true;
                }
            });

            if (!Number.isFinite(amount) || amount < 0) {
                await ctx.reply(getText(lang, 'wizard.ask_price_number'));
                return;
            }

            session.price = amount;
            session.currency = currency;
            session.updatedAt = Date.now();

            if (!matchedCurrency) {
                const kb = new InlineKeyboard();
                SUPPORTED_CURRENCIES.forEach((c, i) => {
                    kb.text(c, `wizard_curr:${c}`);
                    if ((i + 1) % 3 === 0) kb.row();
                });
                kb.row().text(getText(lang, 'buttons.cancel'), 'action_main_menu');
                await ctx.reply(getText(lang, 'wizard.ask_currency'), { reply_markup: kb });
            } else {
                await finishWizard(ctx, session, lang);
            }
        }
    });

    bot.callbackQuery(/^wizard_curr:(.+)$/, async (ctx) => {
        const currency = ctx.match[1];
        const lang = resolveLang(ctx);
        const session = getSession(ctx.from?.id);
        if (!session) {
            await safeAnswerCallback(ctx, getText(lang, 'messages.session_expired'));
            return;
        }
        if (!SUPPORTED_CURRENCIES.includes(currency as any)) {
            await safeAnswerCallback(ctx, getText(lang, 'messages.error_generic'));
            return;
        }
        session.currency = currency;
        await safeAnswerCallback(ctx);
        await finishWizard(ctx, session, lang);
    });

    bot.callbackQuery(/^wizard_skip:(url|login|price)$/, async (ctx) => {
        const stepToSkip = ctx.match[1];
        const lang = resolveLang(ctx);
        const session = getSession(ctx.from?.id);
        if (!session) {
            await safeAnswerCallback(ctx, getText(lang, 'messages.session_expired'));
            return;
        }
        await safeAnswerCallback(ctx);
        session.updatedAt = Date.now();

        if (stepToSkip === 'url') {
            session.url = null;
            session.step = 'LOGIN';
            const kb = new InlineKeyboard()
                .text(getText(lang, 'buttons.skip'), 'wizard_skip:login')
                .row()
                .text(getText(lang, 'buttons.cancel'), 'action_main_menu');
            await safeEditOrReply(ctx, getText(lang, 'wizard.ask_login'), { reply_markup: kb, parse_mode: 'HTML' });
        } else if (stepToSkip === 'login') {
            session.login = null;
            session.step = 'PRICE';
            const kb = new InlineKeyboard()
                .text(getText(lang, 'buttons.skip'), 'wizard_skip:price')
                .row()
                .text(getText(lang, 'buttons.cancel'), 'action_main_menu');
            await safeEditOrReply(ctx, getText(lang, 'wizard.ask_price'), { reply_markup: kb, parse_mode: 'HTML' });
        } else if (stepToSkip === 'price') {
            session.price = 0;
            session.currency = 'RUB';
            await finishWizard(ctx, session, lang);
        }
    });
}
