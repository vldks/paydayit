"use client";

import { useEffect } from "react";
import { useI18n } from "@/lib/i18n";

export default function GlobalError({
    error,
    reset,
}: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    const { t } = useI18n();

    useEffect(() => {
        console.error("Mini App render error:", error);
    }, [error]);

    return (
        <div className="app-page flex min-h-[70dvh] items-center justify-center">
            <div role="alert" className="apple-card w-full max-w-sm rounded-3xl p-6 text-center space-y-4">
                <h2 className="text-lg font-bold text-white">{t('errorBoundary.title')}</h2>
                <p className="text-sm text-slate-400">{t('errorBoundary.description')}</p>
                <button
                    type="button"
                    onClick={reset}
                    className="min-h-11 w-full rounded-xl bg-primary px-4 text-sm font-semibold text-white active:scale-[0.98] transition-transform"
                >
                    {t('errorBoundary.retry')}
                </button>
            </div>
        </div>
    );
}
