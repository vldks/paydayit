"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { BottomNav } from "./BottomNav";
import type { TelegramWebApp } from "@/lib/api";

function syncSafeAreaVars(twa: TelegramWebApp) {
    const root = document.documentElement;
    if (twa.safeAreaInset) {
        root.style.setProperty('--tg-safe-area-top', `${twa.safeAreaInset.top || 0}px`);
        root.style.setProperty('--tg-safe-area-bottom', `${twa.safeAreaInset.bottom || 0}px`);
    }
    if (twa.contentSafeAreaInset) {
        root.style.setProperty('--tg-content-safe-area-top', `${twa.contentSafeAreaInset.top || 0}px`);
        root.style.setProperty('--tg-content-safe-area-bottom', `${twa.contentSafeAreaInset.bottom || 0}px`);
    }
}

export function MobileLayout({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const router = useRouter();

    useEffect(() => {
        if (typeof window === 'undefined' || !window.Telegram?.WebApp) return;
        const twa: TelegramWebApp = window.Telegram.WebApp;
        twa.ready();
        twa.expand();
        twa.disableVerticalSwipes?.();

        const bgColor = twa.themeParams?.bg_color;
        if (bgColor) {
            document.documentElement.style.setProperty('--tg-bg-color', bgColor);
        }

        twa.setHeaderColor?.('secondary_bg_color');
        twa.setBackgroundColor?.('#0b0d10');
        twa.setBottomBarColor?.('#121214');
        syncSafeAreaVars(twa);

        const handleSafeAreaChange = () => syncSafeAreaVars(twa);
        twa.onEvent?.('safeAreaChanged', handleSafeAreaChange);
        twa.onEvent?.('contentSafeAreaChanged', handleSafeAreaChange);

        return () => {
            twa.offEvent?.('safeAreaChanged', handleSafeAreaChange);
            twa.offEvent?.('contentSafeAreaChanged', handleSafeAreaChange);
        };
    }, []);

    useEffect(() => {
        const handleBack = () => {
            // Allow open drawers/dialogs on the current route to intercept BackButton before navigating home.
            const backEvent = new CustomEvent('paydayit:back', { cancelable: true });
            const shouldNavigateHome = window.dispatchEvent(backEvent);
            if (shouldNavigateHome) {
                router.push("/");
            }
        };

        if (typeof window !== 'undefined' && window.Telegram?.WebApp) {
            const twa: TelegramWebApp = window.Telegram.WebApp;

            if (pathname === "/") {
                twa.BackButton.hide();
            } else {
                twa.BackButton.show();
                twa.BackButton.onClick(handleBack);
            }
        }

        return () => {
            if (typeof window !== 'undefined' && window.Telegram?.WebApp) {
                window.Telegram.WebApp.BackButton.offClick(handleBack);
            }
        };
    }, [pathname, router]);

    return (
        <div className="apple-app-shell flex flex-col min-h-[100svh] min-h-[100dvh] bg-background text-slate-50">
            <main className="app-shell-main min-w-0 flex-1">
                {children}
            </main>
            <BottomNav />
        </div>
    );
}
