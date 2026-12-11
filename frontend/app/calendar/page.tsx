"use client";

import { CalendarView } from "@/components/views/CalendarView";
import { useServices } from "@/lib/services-context";
import { useI18n } from "@/lib/i18n";

export default function CalendarPage() {
    const { services, loading, error, refreshServices } = useServices();
    const { t } = useI18n();

    return (
        <div className="app-page pt-4 max-w-2xl mx-auto animate-in fade-in duration-200">
            <header className="mb-4 flex items-center justify-between">
                <h1 className="text-xl font-bold tracking-tight text-white leading-none">
                    {t('nav.calendar')}
                </h1>
            </header>
            {loading && services.length === 0 ? (
                <div aria-busy="true" aria-label={t('nav.calendar')} className="apple-card rounded-[1.25rem] p-4">
                    <div className="mb-5 grid grid-cols-7 gap-2">
                        {Array.from({ length: 7 }).map((_, index) => <div key={index} className="h-4 rounded bg-white/[0.05]" />)}
                    </div>
                    <div className="grid grid-cols-7 gap-2">
                        {Array.from({ length: 35 }).map((_, index) => <div key={index} className="aspect-square rounded-xl bg-white/[0.04]" />)}
                    </div>
                </div>
            ) : error && services.length === 0 ? (
                <div role="alert" className="apple-card flex flex-col items-center gap-3 rounded-2xl p-6 text-center">
                    <p className="text-sm text-slate-300">{t('common.loadError')}</p>
                    <button type="button" onClick={() => void refreshServices()} className="min-h-11 rounded-xl px-4 text-sm font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                        {t('common.retry')}
                    </button>
                </div>
            ) : <CalendarView services={services} />}
        </div>
    );
}
