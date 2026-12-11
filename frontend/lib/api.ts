"use client";

declare global {
    interface Window {
        Telegram?: {
            WebApp: TelegramWebApp;
        };
    }
}

export interface TelegramUser {
    id: number;
    first_name: string;
    last_name?: string;
    username?: string;
    language_code?: string;
    photo_url?: string;
}

export interface TelegramThemeParams {
    bg_color?: string;
    secondary_bg_color?: string;
    text_color?: string;
    hint_color?: string;
    link_color?: string;
    button_color?: string;
    button_text_color?: string;
    bottom_bar_bg_color?: string;
}

export interface TelegramBackButton {
    isVisible: boolean;
    onClick: (callback: () => void) => void;
    offClick: (callback: () => void) => void;
    show: () => void;
    hide: () => void;
}

export interface TelegramMainButton {
    show: () => void;
    hide: () => void;
    onClick: (callback: () => void) => void;
    offClick: (callback: () => void) => void;
    text: string;
    color: string;
    textColor: string;
    isVisible: boolean;
    isActive: boolean;
    isProgressVisible: boolean;
    setParams: (params: Partial<Pick<TelegramMainButton, 'text' | 'color' | 'textColor'>>) => void;
}

export interface TelegramSafeAreaInset {
    top: number;
    bottom: number;
    left: number;
    right: number;
}

export interface TelegramHapticFeedback {
    impactOccurred: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
    notificationOccurred: (type: 'error' | 'success' | 'warning') => void;
    selectionChanged: () => void;
}

export interface TelegramCloudStorage {
    setItem: (key: string, value: string, callback?: (error: string | null, stored?: boolean) => void) => void;
    getItem: (key: string, callback: (error: string | null, value?: string) => void) => void;
    removeItem: (key: string, callback?: (error: string | null, removed?: boolean) => void) => void;
}

export interface TelegramWebApp {
    initData: string;
    initDataUnsafe: {
        user?: TelegramUser;
        start_param?: string;
    };
    ready: () => void;
    expand: () => void;
    close: () => void;
    setHeaderColor?: (colorKey: string) => void;
    setBackgroundColor?: (color: string) => void;
    setBottomBarColor?: (color: string) => void;
    disableVerticalSwipes?: () => void;
    enableVerticalSwipes?: () => void;
    enableClosingConfirmation?: () => void;
    disableClosingConfirmation?: () => void;
    hideKeyboard?: () => void;
    safeAreaInset?: TelegramSafeAreaInset;
    contentSafeAreaInset?: TelegramSafeAreaInset;
    onEvent?: (eventType: string, callback: () => void) => void;
    offEvent?: (eventType: string, callback: () => void) => void;
    HapticFeedback?: TelegramHapticFeedback;
    CloudStorage?: TelegramCloudStorage;
    themeParams: TelegramThemeParams;
    BackButton: TelegramBackButton;
    MainButton: TelegramMainButton;
}

/**
 * PayDayIT API Utility
 * Handles communication with the backend, including Telegram WebApp authentication.
 */

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export interface RequestOptions extends RequestInit {
    useAuth?: boolean;
    timeoutMs?: number;
}

export const getInitData = (): string => {
    if (typeof window !== 'undefined' && window.Telegram?.WebApp) {
        return window.Telegram.WebApp.initData || '';
    }
    return '';
};

export const getTelegramUser = (): TelegramUser | null => {
    if (typeof window !== 'undefined' && window.Telegram?.WebApp) {
        return window.Telegram.WebApp.initDataUnsafe.user || null;
    }
    return null;
};

export function hapticImpact(style: 'light' | 'medium' | 'heavy' = 'light') {
    try {
        window.Telegram?.WebApp?.HapticFeedback?.impactOccurred(style);
    } catch {
        // Ignore on unsupported clients
    }
}

export function hapticNotification(type: 'error' | 'success' | 'warning') {
    try {
        window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred(type);
    } catch {
        // Ignore on unsupported clients
    }
}

export function setClosingConfirmation(enabled: boolean) {
    try {
        const twa = window.Telegram?.WebApp;
        if (!twa) return;
        if (enabled) twa.enableClosingConfirmation?.();
        else twa.disableClosingConfirmation?.();
    } catch {
        // Ignore on unsupported clients
    }
}

export function readCloudStorageItem(key: string): Promise<string | null> {
    return new Promise((resolve) => {
        try {
            const storage = window.Telegram?.WebApp?.CloudStorage;
            if (!storage) {
                resolve(null);
                return;
            }
            storage.getItem(key, (err, value) => {
                resolve(!err && value ? value : null);
            });
        } catch {
            resolve(null);
        }
    });
}

export function writeCloudStorageItem(key: string, value: string): void {
    try {
        window.Telegram?.WebApp?.CloudStorage?.setItem(key, value);
    } catch {
        // Ignore on unsupported clients
    }
}

export async function fetchApi(endpoint: string, options: RequestOptions = {}) {
    const { useAuth = true, timeoutMs = 15_000, signal: callerSignal, ...fetchOptions } = options;

    const url = endpoint.startsWith('http')
        ? endpoint
        : `${API_BASE_URL}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;

    const headers = new Headers(fetchOptions.headers || {});

    if (fetchOptions.body && !headers.has('Content-Type') && !(fetchOptions.body instanceof FormData)) {
        headers.set('Content-Type', 'application/json');
    }

    if (useAuth) {
        const initData = getInitData();
        if (initData) {
            headers.set('x-telegram-init-data', initData);
        } else if (process.env.NODE_ENV === 'development') {
            headers.set('x-dev-user-id', '123456789');
        }
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new DOMException('Request timeout', 'TimeoutError')), timeoutMs);
    const onCallerAbort = () => controller.abort(callerSignal?.reason);
    if (callerSignal) {
        if (callerSignal.aborted) {
            clearTimeout(timer);
            controller.abort(callerSignal.reason);
        } else {
            callerSignal.addEventListener('abort', onCallerAbort, { once: true });
        }
    }

    try {
        const response = await fetch(url, {
            ...fetchOptions,
            headers,
            signal: controller.signal,
        });

        if (!response.ok) {
            const payload = await response.json().catch(() => ({} as { error?: string; message?: string }));
            throw new Error(payload.error || payload.message || `API Error: ${response.status}`);
        }

        return await response.json();
    } finally {
        clearTimeout(timer);
        callerSignal?.removeEventListener('abort', onCallerAbort);
    }
}
