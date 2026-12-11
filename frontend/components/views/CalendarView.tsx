"use client";

import { useEffect, useMemo, useState } from "react";
import { Service } from "@/lib/types";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
    Drawer,
    DrawerContent,
    DrawerHeader,
    DrawerTitle,
    DrawerDescription,
} from "@/components/ui/drawer";
import { ServiceDetails } from "../ServiceDetails";
import { useServices } from "@/lib/services-context";
import { AppIcon } from "@/components/ui/AppIcon";
import { getDaysLeft } from "@/lib/date";
import { getCategoryIcon } from "@/lib/categories";

interface CalendarViewProps {
    services: Service[];
}

const CALENDAR_PALETTE = [
    "bg-service-vps",    // Emerald
    "bg-service-domain", // Amber
    "bg-service-saas",   // Violet
    "bg-service-other",  // Pink
    "bg-primary",        // Blue
];

const CALENDAR_TEXT_PALETTE = [
    "text-service-vps",
    "text-service-domain",
    "text-service-saas",
    "text-service-other",
    "text-primary",
];

const CALENDAR_BG_SOFT_PALETTE = [
    "bg-service-vps/10",
    "bg-service-domain/10",
    "bg-service-saas/10",
    "bg-service-other/10",
    "bg-primary/10",
];

export function CalendarView({ services }: CalendarViewProps) {
    const { refreshServices, user } = useServices();
    const [currentDate, setCurrentDate] = useState(new Date());
    const [selectedDate, setSelectedDate] = useState<Date | null>(null);
    const [drawerOpen, setDrawerOpen] = useState(false);
    const [selectedServiceForEdit, setSelectedServiceForEdit] = useState<Service | null>(null);
    const [detailsOpen, setDetailsOpen] = useState(false);

    const { t, lang } = useI18n();

    useEffect(() => {
        if (!drawerOpen) return;
        const onBack = (event: Event) => {
            event.preventDefault();
            setDrawerOpen(false);
        };
        window.addEventListener('paydayit:back', onBack);
        return () => window.removeEventListener('paydayit:back', onBack);
    }, [drawerOpen]);

    const daysInMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    const firstDayOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1).getDay();

    const prevMonth = () => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
    const nextMonth = () => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));

    const servicesByDate = useMemo(() => {
        const index = new Map<string, Service[]>();
        for (const service of services) {
            if (!service.end_date) continue;
            const dateKey = service.end_date.slice(0, 10);
            const dayServices = index.get(dateKey);
            if (dayServices) dayServices.push(service);
            else index.set(dateKey, [service]);
        }
        return index;
    }, [services]);

    const getServicesForDate = (year: number, month: number, day: number) => {
        const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        return servicesByDate.get(dateStr) ?? [];
    };

    const openServiceDetails = (service: Service) => {
        setSelectedServiceForEdit(service);
        setDetailsOpen(true);
        setDrawerOpen(false);
    };

    const getServiceColorIndex = (day: number, serviceIndex: number) => {
        return (day + serviceIndex) % CALENDAR_PALETTE.length;
    };

    const renderCellBackground = (day: number, dayServices: Service[]) => {
        const count = dayServices.length;
        if (count === 0) return null;

        const partBaseClass = "h-full transition-colors duration-200";

        // 1 service — 100% solid fill
        if (count === 1) {
            const colorIdx = getServiceColorIndex(day, 0);
            return (
                <div className={cn("absolute inset-0.5 rounded-xl overflow-hidden", CALENDAR_PALETTE[colorIdx], "opacity-80")} />
            );
        }

        // 2 services — split halves (vertical slices)
        if (count === 2) {
            return (
                <div className="absolute inset-0.5 rounded-xl overflow-hidden flex gap-[1px]">
                    {dayServices.map((_, i) => {
                        const colorIdx = getServiceColorIndex(day, i);
                        return <div key={i} className={cn("flex-1", partBaseClass, CALENDAR_PALETTE[colorIdx])} />;
                    })}
                </div>
            );
        }

        // 3 services — thirds (vertical slices)
        if (count === 3) {
            return (
                <div className="absolute inset-0.5 rounded-xl overflow-hidden flex gap-[1px]">
                    {dayServices.map((_, i) => {
                        const colorIdx = getServiceColorIndex(day, i);
                        return <div key={i} className={cn("flex-1", partBaseClass, CALENDAR_PALETTE[colorIdx])} />;
                    })}
                </div>
            );
        }

        // 4+ services — 2x2 grid with overflow indicator
        return (
            <div className="absolute inset-0.5 rounded-xl overflow-hidden">
                <div className="absolute inset-0 grid grid-cols-2 grid-rows-2 gap-[1px]">
                    {dayServices.slice(0, 4).map((_, i) => {
                        const colorIdx = getServiceColorIndex(day, i);
                        return <div key={i} className={cn(partBaseClass, CALENDAR_PALETTE[colorIdx])} />;
                    })}
                </div>
                {count > 4 && (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <span className="text-[10px] font-black text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.5)]">4+</span>
                    </div>
                )}
            </div>
        );
    };

    const totalDays = daysInMonth(currentDate);
    const startDay = firstDayOfMonth(currentDate);
    const prevMonthDays = daysInMonth(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
    const today = new Date();

    const selectedServices = selectedDate
        ? getServicesForDate(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate())
        : [];

    const dailyTotalConverted = selectedServices.reduce((acc, s) => acc + (Number(s.converted_price) || 0), 0);
    const userCurrency = user?.primary_currency || 'RUB';

    const weekDays = t('common.weekDays') as unknown as string[];

    return (
        <div className="flex flex-col animate-in fade-in duration-200">
            <div className="apple-card rounded-[1.5rem] p-3.5 sm:p-4">
                {/* Month Navigation */}
                <div className="flex items-center justify-between px-1 pb-3.5">
                    <button
                        onClick={prevMonth}
                        type="button"
                        aria-label={lang === 'ru' ? 'Предыдущий месяц' : 'Previous month'}
                        className="min-h-11 min-w-11 p-2 rounded-full hover:bg-white/10 active:bg-white/15 text-slate-300 hover:text-white transition-colors"
                    >
                        <AppIcon name="chevron_left" className="text-xl" />
                    </button>
                    <h2 className="text-base sm:text-lg font-bold text-white capitalize">
                        {currentDate.toLocaleString(lang, { month: 'long', year: 'numeric' })}
                    </h2>
                    <button
                        onClick={nextMonth}
                        type="button"
                        aria-label={lang === 'ru' ? 'Следующий месяц' : 'Next month'}
                        className="min-h-11 min-w-11 p-2 rounded-full hover:bg-white/10 active:bg-white/15 text-slate-300 hover:text-white transition-colors"
                    >
                        <AppIcon name="chevron_right" className="text-xl" />
                    </button>
                </div>

                {/* Weekday Headers */}
                <div className="grid grid-cols-7 mb-1.5">
                    {weekDays.map((d, i) => (
                        <div key={i} className="text-center text-[11px] font-semibold text-slate-400 py-1">
                            {d}
                        </div>
                    ))}
                </div>

                {/* Calendar Grid */}
                <div className="grid grid-cols-7 gap-y-2 gap-x-1">
                    {/* Padding from prev month */}
                    {Array.from({ length: startDay }).map((_, i) => (
                        <div key={`prev-${i}`} className="aspect-square flex items-center justify-center">
                            <span className="text-xs text-slate-600 tabular-nums">{prevMonthDays - startDay + i + 1}</span>
                        </div>
                    ))}

                    {/* Current month days */}
                    {Array.from({ length: totalDays }).map((_, idx) => {
                        const day = idx + 1;
                        const dateKey = new Date(currentDate.getFullYear(), currentDate.getMonth(), day);
                        const dayServices = getServicesForDate(currentDate.getFullYear(), currentDate.getMonth(), day);
                        const isToday = today.toDateString() === dateKey.toDateString();
                        const isSelected = selectedDate?.toDateString() === dateKey.toDateString();
                        const hasServices = dayServices.length > 0;

                        return (
                            <button
                                key={day}
                                onClick={() => {
                                    setSelectedDate(dateKey);
                                    if (dayServices.length > 0) setDrawerOpen(true);
                                }}
                                aria-label={`${dateKey.toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric' })}${hasServices ? `, ${dayServices.length} ${t('common.assets')}` : ''}`}
                                type="button"
                                className={cn(
                                    "aspect-square relative cursor-pointer outline-none group min-w-0 rounded-xl focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset",
                                    isSelected && "z-10"
                                )}
                            >
                                {/* selected ring */}
                                {isSelected && (
                                    <div className="absolute -inset-0.5 rounded-xl border-2 border-primary z-20" />
                                )}

                                {/* background (services) */}
                                {renderCellBackground(day, dayServices)}

                                {/* Day number */}
                                <div className="absolute inset-0 flex items-center justify-center z-10">
                                    {isToday ? (
                                        <div className="w-7 h-7 bg-primary rounded-full flex items-center justify-center shadow-lg shadow-primary/40">
                                            <span className="text-sm font-bold text-white tabular-nums">{day}</span>
                                        </div>
                                    ) : (
                                        <span className={cn(
                                            "text-sm font-medium tabular-nums",
                                            hasServices ? "text-white drop-shadow-lg font-bold" : "text-slate-300 group-hover:text-white transition-colors"
                                        )}>
                                            {day}
                                        </span>
                                    )}
                                </div>
                            </button>
                        );
                    })}

                    {/* Fill remaining cells */}
                    {Array.from({ length: Math.max(0, 42 - startDay - totalDays) }).map((_, i) => (
                        <div key={`next-${i}`} className="aspect-square flex items-center justify-center">
                            <span className="text-xs text-slate-600 tabular-nums">{i + 1}</span>
                        </div>
                    ))}
                </div>
            </div>

            {/* Service Edit Dialog */}
            <ServiceDetails
                service={selectedServiceForEdit}
                open={detailsOpen}
                onOpenChange={setDetailsOpen}
                onUpdate={() => void refreshServices(true)}
            />

            {/* Drawer: services on selected day */}
            <Drawer open={drawerOpen} onOpenChange={setDrawerOpen}>
                <DrawerContent className="max-h-[85dvh] apple-sheet border-t border-white/10 rounded-t-[1.75rem] shadow-2xl">
                    <DrawerHeader className="pb-4 pt-3 px-5 flex flex-row items-start justify-between">
                        <div className="space-y-1 text-left">
                            <DrawerTitle className="text-xl sm:text-2xl font-bold text-white capitalize tracking-tight">
                                {selectedDate?.toLocaleDateString(lang, { day: 'numeric', month: 'long' })}
                            </DrawerTitle>
                            <DrawerDescription className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-2">
                                <span>{selectedServices.length} {t('common.assets')} {lang === 'ru' ? 'истекают' : 'expiring'}</span>
                                <span className="w-1 h-1 rounded-full bg-slate-600" />
                                <span className="text-primary tabular-nums">
                                    {dailyTotalConverted.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })} {userCurrency} {t('common.total')}
                                </span>
                            </DrawerDescription>
                        </div>
                        <button
                            type="button"
                            className="min-h-11 rounded-xl px-2.5 text-[13px] font-semibold text-primary hover:text-primary-dark transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                            {lang === 'ru' ? 'Оплатить все' : 'Pay All'}
                        </button>
                    </DrawerHeader>
                    
                    <div className="px-4 pb-[max(1.5rem,env(safe-area-inset-bottom,1.5rem))] overflow-y-auto space-y-2.5 max-h-[60dvh] scrollbar-none">
                        {selectedServices.map((service, i) => {
                            const cat = service.category?.toLowerCase() || 'other';
                            const daysLeft = getDaysLeft(service.end_date);
                            const isDueToday = daysLeft <= 0;
                            const colorIdx = getServiceColorIndex(selectedDate?.getDate() || 0, i);

                            return (
                                <div
                                    key={service.id}
                                    onClick={() => openServiceDetails(service)}
                                    onKeyDown={(event) => {
                                        if (event.key === 'Enter' || event.key === ' ') {
                                            event.preventDefault();
                                            openServiceDetails(service);
                                        }
                                    }}
                                    role="button"
                                    tabIndex={0}
                                    aria-label={`${service.name}, ${service.end_date}`}
                                    className="flex items-center gap-3.5 p-3.5 rounded-2xl border border-white/8 bg-white/[0.035] hover:bg-white/[0.07] hover:border-white/14 transition-[background-color,border-color,transform] duration-200 ease-out cursor-pointer active:scale-[0.99] group outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                >
                                    <div className={cn(
                                        "w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105", 
                                        CALENDAR_BG_SOFT_PALETTE[colorIdx]
                                    )}>
                                        <AppIcon name={getCategoryIcon(cat)} className={cn("text-[22px]", CALENDAR_TEXT_PALETTE[colorIdx])} />
                                    </div>
                                    
                                    <div className="flex-1 min-w-0">
                                        <h4 className="content-wrap line-clamp-2 font-semibold text-[15px] text-white leading-snug">{service.name}</h4>
                                        <p className="content-wrap line-clamp-1 text-[11px] font-medium text-slate-400 mt-0.5">
                                            {t(`addService.categories.${cat}`)}
                                        </p>
                                    </div>
                                    
                                    <div className="text-right shrink-0 space-y-0.5">
                                        <div className="font-bold text-[14px] text-white tabular-nums">
                                            {service.price > 0 ? (
                                                <>
                                                    {service.price.toLocaleString()} <span className="text-[10px] font-semibold text-slate-400 uppercase">{service.currency}</span>
                                                </>
                                            ) : '—'}
                                        </div>
                                        <div className={cn(
                                            "text-[10px] font-bold uppercase tracking-tight",
                                            isDueToday ? "text-red-400" : "text-amber-400"
                                        )}>
                                            {isDueToday ? (lang === 'ru' ? 'Сегодня' : 'Due Today') : (lang === 'ru' ? 'Истекает' : 'Expiring')}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </DrawerContent>
            </Drawer>
        </div>
    );
}
