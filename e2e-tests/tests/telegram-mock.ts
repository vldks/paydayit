import crypto from 'node:crypto';
import { Page } from '@playwright/test';

type MockTelegramUser = {
    id: number;
    first_name: string;
    last_name?: string;
    username?: string;
    language_code?: string;
};

function buildInitData(botToken: string, user: MockTelegramUser) {
    const authDate = Math.floor(Date.now() / 1000).toString();
    const fields = {
        auth_date: authDate,
        query_id: 'test_query',
        user: JSON.stringify(user),
    };

    const dataCheckString = Object.entries(fields)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, value]) => `${key}=${value}`)
        .join('\n');

    const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
    const hash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

    return new URLSearchParams({
        ...fields,
        hash,
    }).toString();
}

export async function injectTelegramMock(page: Page) {
    const user: MockTelegramUser = {
        id: 99999999,
        first_name: 'E2E',
        last_name: 'Tester',
        username: 'e2e_tester',
        language_code: 'ru',
    };

    const initData = buildInitData(process.env.TELEGRAM_BOT_TOKEN || 'e2e-test-bot-token', user);

    await page.addInitScript(
        ({ initData, user }) => {
            (window as any).Telegram = {
                WebApp: {
                    initData,
                    initDataUnsafe: {
                        user,
                        start_param: '',
                    },
                    ready: () => { },
                    expand: () => { },
                    close: () => { },
                    MainButton: {
                        show: () => { },
                        hide: () => { },
                        onClick: () => { },
                        offClick: () => { },
                        text: 'CONTINUE',
                        color: '#000000',
                        textColor: '#ffffff',
                        isVisible: false,
                        isActive: true,
                        isProgressVisible: false,
                        setParams: () => { },
                    },
                    BackButton: {
                        isVisible: false,
                        onClick: () => { },
                        offClick: () => { },
                        show: () => { },
                        hide: () => { },
                    },
                    HapticFeedback: {
                        impactOccurred: () => { },
                        notificationOccurred: () => { },
                        selectionChanged: () => { },
                    },
                    ThemeParams: {
                        bg_color: '#000000',
                        text_color: '#ffffff',
                        hint_color: '#888888',
                        link_color: '#2481cc',
                        button_color: '#5288c1',
                        button_text_color: '#ffffff',
                    },
                    colorScheme: 'dark',
                }
            };
        },
        { initData, user },
    );
}
