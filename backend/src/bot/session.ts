import { Bot, Context, InlineKeyboard } from 'grammy';
import { getText } from '../constants/texts';
import { resolveWebAppUrl } from '../config';
import { truncateCodePoints } from '../utils/html';

export interface BotSession {
    step: string;
    category?: string;
    name?: string;
    date?: string;
    url?: string | null;
    login?: string | null;
    price?: number;
    currency?: string;
    pendingServices?: any[];
    updatedAt: number;
}

const SESSION_TTL_MS = 30 * 60 * 1000;
export const LIST_PAGE_SIZE = 12;

const sessions = new Map<number, BotSession>();
export const ctxLanguages = new WeakMap<Context, string>();
const answeredCallbacks = new WeakSet<Context>();

const cleanupInterval = setInterval(() => {
    const now = Date.now();
    for (const [userId, session] of sessions.entries()) {
        if (now - session.updatedAt > SESSION_TTL_MS) {
            sessions.delete(userId);
        }
    }
}, 5 * 60 * 1000);
cleanupInterval.unref?.();

export function setSession(userId: number, data: Omit<BotSession, 'updatedAt'>) {
    if (sessions.size > 5000 && !sessions.has(userId)) {
        const oldestKey = sessions.keys().next().value;
        if (oldestKey !== undefined) sessions.delete(oldestKey);
    }
    sessions.set(userId, { ...data, updatedAt: Date.now() });
}

export function getSession(userId?: number): BotSession | undefined {
    if (!userId) return undefined;
    const session = sessions.get(userId);
    if (!session) return undefined;
    if (Date.now() - session.updatedAt > SESSION_TTL_MS) {
        sessions.delete(userId);
        return undefined;
    }
    return session;
}

export function clearSession(userId?: number) {
    if (userId) sessions.delete(userId);
}

export function resolveLang(ctx: Context): 'ru' | 'en' {
    const lang = ctxLanguages.get(ctx);
    if (lang === 'ru' || lang === 'en') return lang;
    return ctx.from?.language_code === 'ru' ? 'ru' : 'en';
}

export async function safeAnswerCallback(ctx: Context, text?: string, showAlert = false) {
    if (!ctx.callbackQuery || answeredCallbacks.has(ctx)) return;
    answeredCallbacks.add(ctx);
    const safeText = text ? truncateCodePoints(text, 200) : undefined;
    await ctx.answerCallbackQuery(safeText ? { text: safeText, show_alert: showAlert } : undefined).catch(() => undefined);
}

export async function safeEditOrReply(ctx: Context, text: string, extra: Record<string, any> = {}) {
    const options = {
        link_preview_options: { is_disabled: true },
        ...extra,
    };
    if (ctx.callbackQuery?.message) {
        try {
            await ctx.editMessageText(text, options);
            return;
        } catch (error: any) {
            const description = String(error?.description || error?.message || '');
            if (description.includes('message is not modified')) {
                return;
            }
        }
    }
    await ctx.reply(text, options);
}

export const getMainMenuKeyboard = (lang: string) => {
    const keyboard = new InlineKeyboard()
        .webApp(getText(lang, 'buttons.open_app'), resolveWebAppUrl(process.env.WEBAPP_URL))
        .row()
        .text(getText(lang, 'buttons.add_service'), 'action_add')
        .text(getText(lang, 'buttons.list_services'), 'action_list')
        .row()
        .text(getText(lang, 'buttons.help'), 'action_help')
        .text(getText(lang, 'buttons.faq'), 'action_faq')
        .row()
        .text(getText(lang, 'buttons.support_start'), 'action_support')
        .row()
        .text(getText(lang, 'buttons.settings'), 'action_settings');

    const donateUrl = process.env.DONATE_URL?.trim();
    if (donateUrl) {
        keyboard.url(getText(lang, 'buttons.donate'), donateUrl);
    }

    return keyboard;
};

export async function syncBotMetadata(bot: Bot) {
    const buildCommands = (lang: 'ru' | 'en') => [
        { command: 'start', description: getText(lang, 'commands.start') },
        { command: 'add', description: getText(lang, 'commands.add') },
        { command: 'list', description: getText(lang, 'commands.list') },
        { command: 'settings', description: getText(lang, 'commands.settings') },
        { command: 'support', description: getText(lang, 'commands.support') },
        { command: 'help', description: getText(lang, 'commands.help') },
        { command: 'cancel', description: getText(lang, 'commands.cancel') },
    ];

    await bot.api.setMyCommands(buildCommands('en'));
    await bot.api.setMyCommands(buildCommands('ru'), { language_code: 'ru' });

    const webAppUrl = resolveWebAppUrl(process.env.WEBAPP_URL);
    await bot.api.setChatMenuButton({
        menu_button: {
            type: 'web_app',
            text: 'PayDayIT',
            web_app: { url: webAppUrl },
        },
    });
}
