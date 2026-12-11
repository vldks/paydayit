"use client";

import { Service } from "@/lib/types";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { ServiceDetails } from "./ServiceDetails";
import { useServices } from "@/lib/services-context";
import { useState, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { AppIcon } from "@/components/ui/AppIcon";
import { fetchApi, hapticNotification } from "@/lib/api";
import { formatDisplayDate, formatMonthYearLabel, getDaysLeft, parseCalendarDate } from "@/lib/date";
import { getCategoryColor, getCategoryIcon } from "@/lib/categories";

interface ListViewProps {
    services: Service[];
    loading?: boolean;
    error?: string | null;
    onRetry?: () => void;
}

export function ListView({ services, loading = false, error, onRetry }: ListViewProps) {
    const { archivedServices, refreshServices, removeServices, bulkArchiveServices, user } = useServices();
    const { t, lang } = useI18n();
    const [activeTab, setActiveTab] = useState<'active' | 'archived'>('active');
    const [selectedService, setSelectedService] = useState<Service | null>(null);
    const [detailsOpen, setDetailsOpen] = useState(false);

    // Selection state (active tab)
    const [selectionMode, setSelectionMode] = useState(false);
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [isMutating, setIsMutating] = useState(false);
    const [actionError, setActionError] = useState<string | null>(null);

    const toggleSelection = (id: string) => {
        const newSet = new Set(selectedIds);
        if (newSet.has(id)) newSet.delete(id);
        else newSet.add(id);
        setSelectedIds(newSet);
    };

    const handleBulkArchive = async () => {
        if (selectedIds.size === 0) return;
        if (!confirm(t('common.confirmArchive') + ` (${selectedIds.size})`)) return;

        setIsMutating(true);
        setActionError(null);
        try {
            const ids = Array.from(selectedIds);
            await bulkArchiveServices(ids);
            hapticNotification('success');
            setSelectedIds(new Set());
            setSelectionMode(false);
        } catch (err) {
            console.error(err);
            hapticNotification('error');
            setActionError(err instanceof Error ? err.message : t('common.bulkActionError'));
        } finally {
            setIsMutating(false);
        }
    };

    const handleBulkDelete = async () => {
        if (selectedIds.size === 0) return;
        if (!confirm(t('common.confirmDelete') + ` (${selectedIds.size})`)) return;

        setIsMutating(true);
        setActionError(null);
        try {
            const ids = Array.from(selectedIds);
            await fetchApi('/api/services/bulk-delete', {
                method: 'POST',
                body: JSON.stringify({ ids }),
            });
            hapticNotification('success');
            removeServices(ids);
            setSelectedIds(new Set());
            setSelectionMode(false);
            void refreshServices(true);
        } catch (err) {
            console.error(err);
            hapticNotification('error');
            setActionError(err instanceof Error ? err.message : t('common.bulkActionError'));
        } finally {
            setIsMutating(false);
        }
    };

    const groupedByMonth = useMemo(() => {
        return services.reduce((acc, service) => {
            const monthKey = service.end_date.slice(0, 7);
            if (!acc[monthKey]) {
                acc[monthKey] = {
                    label: formatMonthYearLabel(service.end_date, lang),
                    services: [],
                };
            }
            acc[monthKey].services.push(service);
            return acc;
        }, {} as Record<string, { label: string; services: Service[] }>);
    }, [services, lang]);

    const sortedMonthKeys = useMemo(() => {
        return Object.keys(groupedByMonth).sort();
    }, [groupedByMonth]);

    if (services.length === 0 && archivedServices.length === 0) {
        if (loading) {
            return (
                <div aria-busy="true" aria-label={t('common.assetsList')} className="space-y-2">
                    {Array.from({ length: 3 }).map((_, index) => (
                        <div key={index} className="flex min-h-20 items-center gap-3 border-b border-white/5 px-4 py-3">
                            <div className="size-9 shrink-0 rounded-xl bg-white/[0.06]" />
                            <div className="min-w-0 flex-1 space-y-2">
                                <div className="h-3 w-2/3 rounded bg-white/[0.07]" />
                                <div className="h-2.5 w-1/2 rounded bg-white/[0.04]" />
                            </div>
                            <div className="h-4 w-12 rounded bg-white/[0.05]" />
                        </div>
                    ))}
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
            <div className="flex flex-col items-center justify-center py-32 px-6 text-center">
                <div className="apple-card w-20 h-20 rounded-[1.35rem] flex items-center justify-center mb-8">
                    <AppIcon name="search_off" className="text-3xl text-slate-500" />
                </div>
                <h3 className="text-lg font-bold mb-1 text-white">{t('common.noServices')}</h3>
                <p className="text-slate-400 mb-8 max-w-[200px] text-xs font-medium">{t('common.noServicesDesc')}</p>
            </div>
        );
    }

    return (
        <div className="flex flex-col w-full max-w-md mx-auto animate-in fade-in duration-200 pb-1">
            {/* Active / Archive Switcher */}
            {(archivedServices.length > 0 || activeTab === 'archived') && (
                <div className="apple-material-subtle flex p-1 rounded-xl mb-3">
                    <button
                        type="button"
                        onClick={() => {
                            setActiveTab('active');
                            setActionError(null);
                        }}
                        className={cn(
                            "flex-1 py-2 rounded-lg text-[10px] font-black uppercase tracking-[0.14em] transition-all",
                            activeTab === 'active' ? "bg-primary text-white shadow-md" : "text-slate-400 hover:text-white",
                        )}
                    >
                        {t('common.activeTab')} ({services.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setActiveTab('archived');
                            setSelectionMode(false);
                            setSelectedIds(new Set());
                            setActionError(null);
                        }}
                        className={cn(
                            "flex-1 py-2 rounded-lg text-[10px] font-black uppercase tracking-[0.14em] transition-all",
                            activeTab === 'archived' ? "bg-primary text-white shadow-md" : "text-slate-400 hover:text-white",
                        )}
                    >
                        {t('common.archiveTab')} ({archivedServices.length})
                    </button>
                </div>
            )}

            {actionError && (
                <div role="alert" className="mb-3 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-2.5 text-xs font-medium text-red-300">
                    {actionError}
                </div>
            )}

            {activeTab === 'active' ? (
                services.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-24 px-6 text-center">
                        <div className="apple-card w-16 h-16 rounded-2xl flex items-center justify-center mb-5">
                            <AppIcon name="search_off" className="text-2xl text-slate-500" />
                        </div>
                        <h3 className="text-base font-bold mb-1 text-white">{t('common.noServices')}</h3>
                        <p className="text-slate-400 max-w-[220px] text-xs font-medium">{t('common.noServicesDesc')}</p>
                    </div>
                ) : (
                    <>
                        {/* Header Actions */}
                        <div className="apple-material-subtle flex justify-between items-center h-12 px-4 sticky top-0 z-30 rounded-2xl mb-3">
                            <h2 className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">
                                {selectionMode ? t('common.selectedCount', { count: selectedIds.size }) : t('common.assetsList')}
                            </h2>
                            <button
                                type="button"
                                onClick={() => {
                                    setSelectionMode(!selectionMode);
                                    setSelectedIds(new Set());
                                    setActionError(null);
                                }}
                                className="min-h-10 rounded-xl px-2.5 text-[11px] font-bold uppercase tracking-[0.14em] text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            >
                                {selectionMode ? t('addService.cancel') : t('common.edit')}
                            </button>
                        </div>

                        {sortedMonthKeys.map((month) => {
                            const group = groupedByMonth[month];
                            const totalMonthConverted = group.services.reduce((sum, s) => sum + (Number(s.converted_price) || 0), 0);
                            const userCurrency = user?.primary_currency || 'RUB';

                            return (
                                <section key={month} className="mb-3.5 apple-card rounded-[1.25rem] overflow-hidden">
                                    <div className="bg-white/[0.03] px-4 py-2 border-b border-white/8 flex justify-between items-center">
                                        <h2 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider capitalize">{group.label}</h2>
                                        {totalMonthConverted > 0 && (
                                            <span className="text-[11px] font-bold text-primary uppercase tabular-nums">
                                                {totalMonthConverted.toLocaleString(undefined, { maximumFractionDigits: 0 })} {userCurrency}
                                            </span>
                                        )}
                                    </div>

                                    <div className="divide-y divide-white/8">
                                        {group.services.map((service) => {
                                            const daysLeft = getDaysLeft(service.end_date);
                                            const d = parseCalendarDate(service.end_date);
                                            const dd = String(d.getDate()).padStart(2, '0');
                                            const mm = String(d.getMonth() + 1).padStart(2, '0');

                                            const catKey = (service.category || 'other').toLowerCase();
                                            const iconClass = getCategoryColor(catKey);
                                            const iconName = getCategoryIcon(catKey);
                                            const isSelected = selectedIds.has(service.id);

                                            return (
                                                <div
                                                    key={service.id}
                                                    onClick={() => {
                                                        if (selectionMode) toggleSelection(service.id);
                                                        else {
                                                            setSelectedService(service);
                                                            setDetailsOpen(true);
                                                        }
                                                    }}
                                                    onKeyDown={(event) => {
                                                        if ((event.key === 'Enter' || event.key === ' ') && event.target === event.currentTarget) {
                                                            event.preventDefault();
                                                            if (selectionMode) toggleSelection(service.id);
                                                            else {
                                                                setSelectedService(service);
                                                                setDetailsOpen(true);
                                                            }
                                                        }
                                                    }}
                                                    role="button"
                                                    tabIndex={0}
                                                    aria-label={service.name}
                                                    className={cn(
                                                        "group relative flex items-center gap-3 px-4 py-2.5 transition-all duration-200 ease-out cursor-pointer active:bg-white/5 active:scale-[0.99] outline-none focus-visible:bg-white/[0.04] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary",
                                                        isSelected ? "bg-primary/5" : "hover:bg-white/[0.015]",
                                                    )}
                                                >
                                                    {selectionMode && (
                                                        <div className="flex items-center justify-center shrink-0 w-6 h-6 animate-in slide-in-from-left-2 duration-300">
                                                            <div
                                                                className={cn(
                                                                    "w-5 h-5 rounded-full border-2 transition-all flex items-center justify-center",
                                                                    isSelected ? "bg-primary border-primary" : "border-white/20 bg-transparent",
                                                                )}
                                                            >
                                                                {isSelected && <AppIcon name="check" className="text-white text-[14px] font-bold" />}
                                                            </div>
                                                        </div>
                                                    )}

                                                    <div
                                                        className={cn(
                                                            "flex items-center justify-center shrink-0 w-9 h-9 rounded-xl transition-transform",
                                                            iconClass,
                                                            !selectionMode && "group-hover:scale-105",
                                                        )}
                                                    >
                                                        <AppIcon name={iconName} className="text-[20px]" />
                                                    </div>

                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex justify-between items-center gap-2">
                                                            <h3 className="content-wrap line-clamp-2 text-[14px] font-bold text-white leading-tight">{service.name}</h3>
                                                            <div className="text-right shrink-0">
                                                                <div
                                                                    className={cn(
                                                                        "text-[9px] font-black px-1.5 py-0.5 rounded-md whitespace-nowrap uppercase tracking-tighter",
                                                                        daysLeft <= 3 ? "text-red-400 bg-red-400/10" : "text-slate-500 bg-white/5",
                                                                    )}
                                                                >
                                                                    {daysLeft <= 0 ? t('common.expired') : daysLeft <= 3 ? `${daysLeft} ${t('common.days')}` : `${dd}.${mm}`}
                                                                </div>
                                                            </div>
                                                        </div>
                                                        <div className="flex justify-between items-center mt-0.5">
                                                            <p className="content-wrap line-clamp-1 text-[12px] font-medium text-slate-400">
                                                                {service.url ? service.url.replace(/^https?:\/\/(www\.)?/, '') : t(`addService.categories.${catKey}`)}
                                                            </p>
                                                            {service.price > 0 && (
                                                                <p className="text-[11px] font-bold text-slate-200 tabular-nums shrink-0 ml-2">
                                                                    {service.price.toLocaleString()} <span className="text-[9px] font-semibold text-slate-400 uppercase">{service.currency}</span>
                                                                </p>
                                                            )}
                                                        </div>
                                                    </div>

                                                    {!selectionMode ? (
                                                        <span aria-hidden="true" className="shrink-0 w-10 h-10 flex items-center justify-center text-slate-500 group-hover:text-primary group-hover:bg-primary/10 rounded-lg transition-[transform,color,background-color] duration-200">
                                                            <AppIcon name="info" className="text-[20px]" />
                                                        </span>
                                                    ) : (
                                                        <span aria-hidden="true" className="shrink-0 w-8 h-8" />
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </section>
                            );
                        })}

                        {/* Bulk Actions Bar */}
                        {selectionMode && selectedIds.size > 0 && (
                            <div className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 w-[calc(100%-2rem)] max-w-sm z-50 animate-in slide-in-from-bottom-2 duration-200">
                                <div className="apple-toolbar border border-white/10 rounded-[1.25rem] p-3 flex items-center justify-between gap-2">
                                    <div className="pl-1">
                                        <p className="text-[10px] font-black text-white uppercase tracking-widest">{t('common.selectedCount', { count: selectedIds.size })}</p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Button
                                            onClick={handleBulkArchive}
                                            disabled={isMutating}
                                            variant="secondary"
                                            className="h-10 px-3.5 rounded-xl font-bold text-xs uppercase tracking-wider"
                                        >
                                            {isMutating ? <AppIcon name="progress_activity" className="animate-spin" /> : t('common.archiveSelected')}
                                        </Button>
                                        <Button
                                            onClick={handleBulkDelete}
                                            disabled={isMutating}
                                            variant="destructive"
                                            className="h-10 px-4 rounded-xl font-bold text-xs uppercase tracking-wider shadow-lg shadow-red-500/20"
                                        >
                                            {isMutating ? <AppIcon name="progress_activity" className="animate-spin" /> : `${t('common.deleteSelected')} (${selectedIds.size})`}
                                        </Button>
                                    </div>
                                </div>
                            </div>
                        )}
                    </>
                )
            ) : archivedServices.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-24 px-6 text-center">
                    <div className="apple-card w-16 h-16 rounded-2xl flex items-center justify-center mb-5">
                        <AppIcon name="archive" className="text-2xl text-slate-500" />
                    </div>
                    <h3 className="text-base font-bold mb-1 text-white">{t('common.archivedEmpty')}</h3>
                    <p className="text-slate-400 max-w-[240px] text-xs font-medium">{t('common.archivedEmptyDesc')}</p>
                </div>
            ) : (
                <div className="divide-y divide-white/8 apple-card rounded-[1.25rem] overflow-hidden">
                    {archivedServices.map((service) => {
                        const catKey = (service.category || 'other').toLowerCase();
                        const iconName = getCategoryIcon(catKey);

                        return (
                            <div
                                key={service.id}
                                onClick={() => {
                                    setSelectedService(service);
                                    setDetailsOpen(true);
                                }}
                                onKeyDown={(event) => {
                                    if (event.key === 'Enter' || event.key === ' ') {
                                        event.preventDefault();
                                        setSelectedService(service);
                                        setDetailsOpen(true);
                                    }
                                }}
                                role="button"
                                tabIndex={0}
                                aria-label={service.name}
                                className="flex items-center gap-3 px-4 py-3 opacity-80 hover:opacity-100 hover:bg-white/[0.03] transition-all cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                            >
                                <div className="flex items-center justify-center shrink-0 w-9 h-9 rounded-xl bg-white/5 text-slate-400">
                                    <AppIcon name={iconName} className="text-[20px]" />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <h3 className="content-wrap line-clamp-1 text-[14px] font-bold text-slate-200">{service.name}</h3>
                                    <p className="text-[11px] font-medium text-slate-500 truncate">
                                        {t('common.archivedAt')}: {service.archived_at ? formatDisplayDate(service.archived_at, lang) : formatDisplayDate(service.end_date, lang)}
                                    </p>
                                </div>
                                <span className="rounded-md bg-white/5 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-slate-400 shrink-0">
                                    {t('common.archiveTab')}
                                </span>
                            </div>
                        );
                    })}
                </div>
            )}

            <ServiceDetails
                service={selectedService}
                open={detailsOpen}
                onOpenChange={setDetailsOpen}
                onUpdate={() => void refreshServices(true)}
            />
        </div>
    );
}
