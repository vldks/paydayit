"use client";

import { Service } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ServiceDetails } from "./ServiceDetails";
import { useServices } from "@/lib/services-context";
import { useState } from "react";
import { useI18n } from "@/lib/i18n";
import { AppIcon } from "@/components/ui/AppIcon";
import { getDaysLeft } from "@/lib/date";
import { getCategoryColor, getCategoryIcon } from "@/lib/categories";

interface GatusViewProps {
    services: Service[];
    loading?: boolean;
    error?: string | null;
    onRetry?: () => void;
}

export function GatusView({ services, loading = false, error, onRetry }: GatusViewProps) {
    const { refreshServices, user } = useServices();
    const [selectedService, setSelectedService] = useState<Service | null>(null);
    const [detailsOpen, setDetailsOpen] = useState(false);
    const { t, lang } = useI18n();

    const handleServiceClick = (service: Service) => {
        setSelectedService(service);
        setDetailsOpen(true);
    };

    if (services.length === 0) {
        if (loading) {
            return (
                <div aria-busy="true" aria-label={t('common.assetsList')} className="space-y-4">
                    <div className="grid grid-cols-1 min-[22rem]:grid-cols-2 gap-3 sm:gap-4">
                        <div className="apple-card h-24 rounded-[1.25rem] bg-white/[0.035]" />
                        <div className="apple-card h-24 rounded-[1.25rem] bg-white/[0.035]" />
                    </div>
                    <div className="apple-card h-40 rounded-[1.25rem] bg-white/[0.035]" />
                    <div className="apple-card h-40 rounded-[1.25rem] bg-white/[0.035]" />
                </div>
            );
        }

        if (error) {
            return (
                <div role="alert" className="apple-card flex flex-col items-center gap-3 rounded-2xl p-6 text-center">
                    <p className="text-sm text-slate-300">{t('common.loadError')}</p>
                    <button type="button" onClick={onRetry} className="min-h-11 rounded-xl px-4 text-sm font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                        {t('common.retry')}
                    </button>
                </div>
            );
        }

        return (
            <div className="flex flex-col items-center justify-center h-64 text-muted-foreground space-y-4">
                <div className="p-4 bg-muted/50 rounded-full flex items-center justify-center">
                    <AppIcon name="warning" className="text-[32px] opacity-50" />
                </div>
                <p>{t('common.noServices')}</p>
            </div>
        );
    }

    const sortedServices = services
        .map((service) => ({ service, daysLeft: getDaysLeft(service.end_date) }))
        .sort((a, b) => a.daysLeft - b.daysLeft);

    const totalMonthly = services.reduce((acc, s) => acc + (Number(s.converted_price) || 0), 0);
    const userCurrency = user?.primary_currency || 'RUB';
    const nextRenewalDays = sortedServices[0]?.daysLeft ?? 0;

    return (
        <div className="flex flex-col gap-3.5">
            {/* Top Summary Cards */}
            <div className="grid grid-cols-1 min-[22rem]:grid-cols-2 gap-3">
                <div className="apple-card min-w-0 p-4 rounded-[1.25rem]">
                    <p className="truncate text-[10px] text-slate-400 uppercase font-bold tracking-wider">{t('gatus.monthlyCost')}</p>
                    <p className="content-wrap text-[clamp(1.25rem,5vw,1.5rem)] font-extrabold mt-1 text-white tabular-nums">
                        {totalMonthly.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })} <span className="text-[11px] font-semibold text-slate-400 uppercase">{userCurrency}</span>
                    </p>
                </div>
                <div className="apple-card min-w-0 p-4 rounded-[1.25rem]">
                    <p className="truncate text-[10px] text-slate-400 uppercase font-bold tracking-wider">{t('gatus.nextRenewal')}</p>
                    <div className={cn(
                        "flex min-w-0 items-center gap-1.5 mt-1 font-extrabold text-lg tabular-nums",
                        nextRenewalDays < 7 ? "text-red-400" : nextRenewalDays <= 30 ? "text-amber-400" : "text-emerald-400"
                    )}>
                        <AppIcon name={nextRenewalDays < 7 ? 'warning' : 'schedule'} className="text-xl shrink-0" />
                        <p className="whitespace-nowrap text-[clamp(1.05rem,4vw,1.25rem)]">{nextRenewalDays} {t('common.days')}</p>
                    </div>
                </div>
            </div>

            {/* Service Cards */}
            <div className="grid grid-cols-1 gap-3">
                {sortedServices.map(({ service, daysLeft }, serviceIndex) => {
                    const isCritical = daysLeft < 7;
                    const isWarning = daysLeft <= 30;
                    const cat = (service.category || 'other').toLowerCase();

                    return (
                        <div
                            key={service.id}
                            onClick={() => handleServiceClick(service)}
                            onKeyDown={(event) => {
                                if (event.key === 'Enter' || event.key === ' ') {
                                    event.preventDefault();
                                    handleServiceClick(service);
                                }
                            }}
                            role="button"
                            tabIndex={0}
                            className="apple-card apple-pressable group rounded-[1.25rem] hover:scale-[1.002] active:scale-[0.99] p-4 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            style={{ animationDelay: `${serviceIndex * 60}ms` }}
                        >
                            <div className="flex justify-between items-start gap-3 mb-3.5">
                                <div className="flex gap-3 min-w-0 flex-1">
                                    <div className={cn(
                                        "size-10 rounded-xl flex items-center justify-center shrink-0",
                                        getCategoryColor(cat)
                                    )}>
                                        <AppIcon
                                            name={getCategoryIcon(cat)}
                                            className="text-[22px]"
                                        />
                                    </div>
                                    <div className="min-w-0">
                                        <h3 className="content-wrap line-clamp-2 font-semibold text-[15px] text-white leading-snug">{service.name}</h3>
                                        <p className="text-[11px] text-slate-400 font-medium mt-0.5">
                                            {t(`addService.categories.${cat}`)}
                                        </p>
                                    </div>
                                </div>
                                <div className="text-right shrink-0">
                                    <p className="font-bold text-[14px] text-white tabular-nums">
                                        {service.price > 0 ? (
                                            <>
                                                {service.price.toLocaleString()} <span className="text-[10px] font-semibold text-slate-400 uppercase">{service.currency}</span>
                                            </>
                                        ) : '—'}
                                    </p>
                                    <p className={cn(
                                        "text-[11px] font-bold uppercase tracking-tight mt-0.5 tabular-nums",
                                        isCritical ? "text-red-400" : isWarning ? "text-amber-400" : "text-emerald-400"
                                    )}>
                                        {daysLeft <= 0 ? t('common.expired') : `${daysLeft} ${t('common.days')}`}
                                    </p>
                                </div>
                            </div>

                            <div className="flex flex-col gap-1.5 mt-auto">
                                <div
                                    className="renewal-meter"
                                    role="img"
                                    aria-label={lang === 'ru' ? `До продления ${Math.max(0, daysLeft)} дн.` : `${Math.max(0, daysLeft)} days until renewal`}
                                    style={{
                                        width: '100%',
                                        ['--renewal-progress' as string]: `${Math.min(30, Math.max(0, daysLeft)) / 30 * 100}%`,
                                        ['--renewal-color' as string]: daysLeft <= 1 ? '#ef4444' : daysLeft <= 7 ? '#eab308' : '#10b981',
                                    }}
                                >
                                    <span className="renewal-meter__fill" />
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            <ServiceDetails
                service={selectedService}
                open={detailsOpen}
                onOpenChange={setDetailsOpen}
                onUpdate={() => void refreshServices(true)}
            />
        </div>
    );
}
