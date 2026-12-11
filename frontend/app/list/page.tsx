"use client";

import { ListView } from "@/components/ListView";
import { useServices } from "@/lib/services-context";
import { useI18n } from "@/lib/i18n";

export default function ListPage() {
    const { services, loading, error, refreshServices } = useServices();
    const { t } = useI18n();

    return (
        <div className="app-page pt-4 max-w-2xl mx-auto animate-in fade-in duration-200">
            <header className="mb-4">
                <h1 className="text-xl font-bold tracking-tight text-white leading-none">
                    {t('common.assetsList')}
                </h1>
            </header>
            <ListView services={services} loading={loading} error={error} onRetry={refreshServices} />
        </div>
    );
}
