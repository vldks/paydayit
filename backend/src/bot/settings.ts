import { Bot, Context, InlineKeyboard } from 'grammy';
import { db } from '../db';
import { getText } from '../constants/texts';
import { trackEvent } from '../utils/analytics';
import { SUPPORTED_CURRENCIES } from '../utils/validation';
import {
    clearSession,
    ctxLanguages,
    getMainMenuKeyboard,
    resolveLang,
    safeAnswerCallback,
    safeEditOrReply,
    setSession,
} from './session';

export function registerSettingsAndSupportHandlers(bot: Bot) {
    const renderSettingsScreen = async (ctx: Context, lang: string) => {
        const kb = new InlineKeyboard()
            .text(getText(lang, 'buttons.change_currency'), 'set_currency_list')
            .row()
            .text(getText(lang, 'buttons.change_lang'), `set_lang:${lang === 'ru' ? 'en' : 'ru'}`)
            .row()
            .text(getText(lang, 'buttons.main_menu'), 'action_main_menu');

        await safeEditOrReply(ctx, getText(lang, 'settings.title'), { reply_markup: kb, parse_mode: 'HTML' });
    };

    bot.command('start', async (ctx) => {
        if (ctx.chat?.type !== 'private') return;
        const lang = resolveLang(ctx);
        const payload = ctx.match;

        const userRes = await db.query('SELECT id FROM users WHERE telegram_id = $1', [ctx.from?.id]);
        if (userRes.rows[0]) await trackEvent(userRes.rows[0].id, 'bot_command_start', { payload });

        if (payload === 'support') {
            if (ctx.from?.id) setSession(ctx.from.id, { step: 'SUPPORT_ACTIVE' });
            const kb = new InlineKeyboard().text(getText(lang, 'buttons.support_end'), 'action_end_support');
            await ctx.reply(getText(lang, 'messages.support_welcome'), { reply_markup: kb, parse_mode: 'HTML' });
            return;
        }

        clearSession(ctx.from?.id);
        await ctx.reply(getText(lang, 'messages.welcome'), {
            parse_mode: 'HTML',
            reply_markup: getMainMenuKeyboard(lang),
        });
    });

    bot.command('settings', async (ctx) => {
        if (ctx.chat?.type !== 'private') return;
        await renderSettingsScreen(ctx, resolveLang(ctx));
    });

    bot.callbackQuery('action_settings', async (ctx) => {
        await safeAnswerCallback(ctx);
        await renderSettingsScreen(ctx, resolveLang(ctx));
    });

    bot.callbackQuery(/^set_lang:(ru|en)$/, async (ctx) => {
        const newLang = ctx.match[1];
        await db.query('UPDATE users SET language_code = $1 WHERE telegram_id = $2', [newLang, ctx.from?.id]);
        ctxLanguages.set(ctx, newLang);
        await safeAnswerCallback(ctx, getText(newLang, 'messages.language_updated'));
        await renderSettingsScreen(ctx, newLang);
    });

    bot.callbackQuery('set_currency_list', async (ctx) => {
        const lang = resolveLang(ctx);
        await safeAnswerCallback(ctx);
        const kb = new InlineKeyboard();
        SUPPORTED_CURRENCIES.forEach((c, i) => {
            kb.text(c, `user_curr:${c}`);
            if ((i + 1) % 3 === 0) kb.row();
        });
        kb.row().text(getText(lang, 'buttons.back'), 'action_settings');
        await safeEditOrReply(ctx, getText(lang, 'messages.select_currency'), { reply_markup: kb });
    });

    bot.callbackQuery(/^user_curr:(.+)$/, async (ctx) => {
        const currency = ctx.match[1];
        const lang = resolveLang(ctx);
        if (!SUPPORTED_CURRENCIES.includes(currency as any)) {
            await safeAnswerCallback(ctx, getText(lang, 'messages.error_generic'));
            return;
        }
        await db.query('UPDATE users SET primary_currency = $1 WHERE telegram_id = $2', [currency, ctx.from?.id]);
        await safeAnswerCallback(ctx, getText(lang, 'messages.currency_set', { currency }));
        await safeEditOrReply(ctx, getText(lang, 'messages.welcome'), {
            reply_markup: getMainMenuKeyboard(lang),
            parse_mode: 'HTML',
        });
    });

    bot.command('help', async (ctx) => {
        if (ctx.chat?.type !== 'private') return;
        const lang = resolveLang(ctx);
        await ctx.reply(getText(lang, 'messages.help_text'), {
            parse_mode: 'HTML',
            reply_markup: getMainMenuKeyboard(lang),
        });
    });

    bot.command('cancel', async (ctx) => {
        if (ctx.chat?.type !== 'private') return;
        clearSession(ctx.from?.id);
        const lang = resolveLang(ctx);
        await ctx.reply(getText(lang, 'messages.cancelled'), {
            parse_mode: 'HTML',
            reply_markup: getMainMenuKeyboard(lang),
        });
    });

    bot.command('support', async (ctx) => {
        if (ctx.chat?.type !== 'private') return;
        const userRes = await db.query('SELECT id FROM users WHERE telegram_id = $1', [ctx.from?.id]);
        if (userRes.rows[0]) await trackEvent(userRes.rows[0].id, 'bot_command_support');

        if (ctx.from?.id) setSession(ctx.from.id, { step: 'SUPPORT_ACTIVE' });
        const lang = resolveLang(ctx);
        const kb = new InlineKeyboard().text(getText(lang, 'buttons.support_end'), 'action_end_support');
        await ctx.reply(getText(lang, 'messages.support_welcome'), { reply_markup: kb, parse_mode: 'HTML' });
    });

    bot.callbackQuery('action_support', async (ctx) => {
        if (ctx.from?.id) setSession(ctx.from.id, { step: 'SUPPORT_ACTIVE' });
        const lang = resolveLang(ctx);
        const kb = new InlineKeyboard().text(getText(lang, 'buttons.support_end'), 'action_end_support');
        await safeAnswerCallback(ctx);
        await safeEditOrReply(ctx, getText(lang, 'messages.support_welcome'), { reply_markup: kb, parse_mode: 'HTML' });
    });

    bot.callbackQuery('action_end_support', async (ctx) => {
        clearSession(ctx.from?.id);
        const lang = resolveLang(ctx);
        await safeAnswerCallback(ctx);
        await safeEditOrReply(ctx, getText(lang, 'messages.support_ended'), {
            reply_markup: getMainMenuKeyboard(lang),
            parse_mode: 'HTML',
        });
    });

    bot.callbackQuery('action_faq', async (ctx) => {
        const lang = resolveLang(ctx);
        await safeAnswerCallback(ctx);
        await safeEditOrReply(ctx, getText(lang, 'messages.faq_text'), {
            parse_mode: 'HTML',
            reply_markup: new InlineKeyboard().text(getText(lang, 'buttons.main_menu'), 'action_main_menu'),
        });
    });

    bot.callbackQuery('action_help', async (ctx) => {
        const lang = resolveLang(ctx);
        await safeAnswerCallback(ctx);
        await safeEditOrReply(ctx, getText(lang, 'messages.help_text'), {
            parse_mode: 'HTML',
            reply_markup: getMainMenuKeyboard(lang),
        });
    });

    bot.callbackQuery('action_main_menu', async (ctx) => {
        clearSession(ctx.from?.id);
        const lang = resolveLang(ctx);
        await safeAnswerCallback(ctx);
        await safeEditOrReply(ctx, getText(lang, 'messages.welcome'), {
            parse_mode: 'HTML',
            reply_markup: getMainMenuKeyboard(lang),
        });
    });
}
