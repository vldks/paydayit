"use client";

import { GatusView } from "./GatusView";
import { useServices } from "@/lib/services-context";
import { useI18n } from "@/lib/i18n";

export default function Dashboard() {
    const { services, loading, error, refreshServices } = useServices();
    const { t } = useI18n();

    return (
        <div className="app-page pt-4 max-w-2xl mx-auto animate-in fade-in duration-200">
            <header className="mb-4 flex items-center justify-between px-0.5">
                <div className="space-y-1.5">
                    <h1 className="text-xl font-bold tracking-tight text-white leading-none">
                        {t('dashboard.title')}
                    </h1>

                    <div className="flex items-center gap-2">
                        <div className="px-2 py-0.5 rounded-full bg-emerald-500/12 border border-emerald-500/20 text-[9px] font-bold text-emerald-400 flex items-center gap-1.5">
                            <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(16,185,129,0.6)]" />
                            {t('dashboard.liveSystem')}
                        </div>
                        <p className="text-[11px] font-medium text-slate-400 uppercase tracking-wider">
                            {t('dashboard.monitoring', { count: services.length })}
                        </p>
                    </div>
                </div>
            </header>

            <main className="animate-in fade-in duration-150">
                <GatusView services={services} loading={loading} error={error} onRetry={refreshServices} />
            </main>
        </div>
    );
}
