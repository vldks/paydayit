import { Bot } from 'grammy';
import { db } from '../db';
import { getText } from '../constants/texts';
import { trackEvent } from '../utils/analytics';
import {
    ctxLanguages,
    getMainMenuKeyboard,
    resolveLang,
    safeAnswerCallback,
    syncBotMetadata,
} from './session';
import { registerSettingsAndSupportHandlers } from './settings';
import { registerServiceHandlers } from './services';
import { registerWizardAndMessageHandlers } from './wizard';

export { getMainMenuKeyboard, syncBotMetadata };

export const setupBot = (token: string) => {
    const bot = new Bot(token);
    bot.catch(async (err) => {
        console.error('Bot middleware error:', err.error);
        if (err.ctx?.callbackQuery) {
            await safeAnswerCallback(err.ctx, getText(resolveLang(err.ctx), 'messages.error_generic'));
        }
    });

    // Private chat RLS-scoped middleware
    bot.use(async (ctx, next) => {
        if (ctx.from?.id && ctx.chat?.type === 'private') {
            const scope = await db.beginAppScoped(ctx.from.id);
            try {
                const userRes = await scope.query(
                    'SELECT id, language_code FROM app_bootstrap_user($1, $2)',
                    [ctx.from.id, ctx.from.language_code || 'en'],
                );

                const userId = userRes.rows[0]?.id;
                if (!userId) throw new Error(`Unable to bootstrap Telegram user ${ctx.from.id}`);
                const savedLang = userRes.rows[0]?.language_code === 'ru' ? 'ru' : 'en';
                ctxLanguages.set(ctx, savedLang);

                if (process.env.MOCK_DB !== 'true') {
                    await scope.query("SELECT set_config('app.current_user_id', $1, true)", [userId]);
                }
                db.enterScope(scope);

                await trackEvent(userId, 'bot_interaction', { type: ctx.callbackQuery ? 'callback' : 'message' });
                await next();
                await scope.commit();
                return;
            } catch (error) {
                console.error('Error syncing user:', error);
                await scope.rollback().catch(() => undefined);
                throw error;
            } finally {
                db.clearScope();
            }
        }
        await next();
    });

    registerSettingsAndSupportHandlers(bot);
    registerServiceHandlers(bot);
    registerWizardAndMessageHandlers(bot);

    return bot;
};
