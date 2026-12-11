"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { dictionary, Language } from './dictionaries';
import { readCloudStorageItem, writeCloudStorageItem } from './api';

export interface FAQItemData {
    q: string;
    a: string;
}

type TranslateFn = {
    (key: 'settings.faqItems'): FAQItemData[];
    (key: 'common.weekDays'): string[];
    (key: string, params?: Record<string, string | number>): string;
};

interface I18nContextType {
    lang: Language;
    setLang: (lang: Language) => void;
    t: TranslateFn;
}

const I18nContext = createContext<I18nContextType | undefined>(undefined);
const LANG_STORAGE_KEY = 'paydayit-lang';
const CLOUD_LANG_KEY = 'paydayit_lang';

function resolveInitialLang(): Language {
    if (typeof window === 'undefined') return 'ru';

    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'ru') return saved;

    const tgLang = window.Telegram?.WebApp?.initDataUnsafe?.user?.language_code;
    if (tgLang === 'en') return 'en';
    return 'ru';
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
    const [lang, setLang] = useState<Language>(resolveInitialLang);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const saved = localStorage.getItem(LANG_STORAGE_KEY);
        if (saved === 'en' || saved === 'ru') return;

        void readCloudStorageItem(CLOUD_LANG_KEY).then((cloudLang) => {
            if ((cloudLang === 'en' || cloudLang === 'ru') && !localStorage.getItem(LANG_STORAGE_KEY)) {
                setLang(cloudLang);
                localStorage.setItem(LANG_STORAGE_KEY, cloudLang);
            }
        });
    }, []);

    const changeLang = useCallback((newLang: Language) => {
        setLang(newLang);
        localStorage.setItem(LANG_STORAGE_KEY, newLang);
        writeCloudStorageItem(CLOUD_LANG_KEY, newLang);
    }, []);

    const isRecord = (value: unknown): value is Record<string, unknown> => {
        return typeof value === 'object' && value !== null && !Array.isArray(value);
    };

    function translate(path: 'settings.faqItems'): FAQItemData[];
    function translate(path: 'common.weekDays'): string[];
    function translate(path: string, params?: Record<string, string | number>): string;
    function translate(path: string, params?: Record<string, string | number>) {
        const keys = path.split('.');
        let current: unknown = dictionary[lang] as Record<string, unknown>;

        for (const k of keys) {
            if (!isRecord(current) || current[k] === undefined) return path;
            current = current[k];
        }

        if (path === 'settings.faqItems' && Array.isArray(current)) {
            return current as FAQItemData[];
        }

        if (path === 'common.weekDays' && Array.isArray(current)) {
            return current as string[];
        }

        if (isRecord(current) && params && typeof params.count === 'number') {
            const n = params.count;
            if (lang === 'ru') {
                if (n % 10 === 1 && n % 100 !== 11) {
                    current = current.one as string;
                } else if (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20)) {
                    current = current.few as string;
                } else {
                    current = current.many as string;
                }
            } else {
                current = n === 1 ? (current.one as string) : (current.other as string);
            }
        }

        if (typeof current === 'string') {
            let text = current;
            if (params) {
                Object.entries(params).forEach(([key, value]) => {
                    text = text.replaceAll(`{{${key}}}`, String(value));
                });
            }
            return text;
        }

        return path;
    }

    const t = translate;

    return (
        <I18nContext.Provider value={{ lang, setLang: changeLang, t }}>
            {children}
        </I18nContext.Provider>
    );
}

export function useI18n() {
    const context = useContext(I18nContext);
    if (!context) {
        throw new Error('useI18n must be used within an I18nProvider');
    }
    return context;
}
