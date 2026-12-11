"use client";

import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useI18n } from "@/lib/i18n";
import { Service } from "@/lib/types";
import { cn } from "@/lib/utils";
import { fetchApi, hapticNotification, setClosingConfirmation } from "@/lib/api";
import { useServices } from "@/lib/services-context";
import { AppIcon } from "@/components/ui/AppIcon";
import { addOneMonthIsoDate, formatDisplayDate } from "@/lib/date";
import { SUPPORTED_CURRENCIES } from "@/lib/currencies";
import { CATEGORY_ICONS, CATEGORY_LIST } from "@/lib/categories";

interface ServiceDetailsProps {
    service: Service | null;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onUpdate: () => void;
}

export function ServiceDetails({ service, open, onOpenChange, onUpdate }: ServiceDetailsProps) {
    const { t, lang } = useI18n();
    const { user, rates, ensureRates, archiveService, unarchiveService } = useServices();
    const [isEditing, setIsEditing] = useState(false);
    const [formData, setFormData] = useState<Partial<Service>>({});
    const [loading, setLoading] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);
    const [copiedLogin, setCopiedLogin] = useState(false);

    useEffect(() => {
        if (!open) return;
        const onBack = (event: Event) => {
            event.preventDefault();
            if (isEditing) {
                setIsEditing(false);
            } else {
                onOpenChange(false);
            }
        };
        window.addEventListener('paydayit:back', onBack);
        return () => window.removeEventListener('paydayit:back', onBack);
    }, [open, isEditing, onOpenChange]);

    useEffect(() => {
        setClosingConfirmation(open && isEditing);
        return () => setClosingConfirmation(false);
    }, [open, isEditing]);

    useEffect(() => {
        if (open && isEditing) {
            void ensureRates();
        }
    }, [open, isEditing, ensureRates]);

    const enterEditMode = () => {
        if (!service) return;
        setFormData({
            name: service.name,
            category: service.category || 'other',
            end_date: addOneMonthIsoDate(service.end_date),
            url: service.url || "",
            login: service.login || "",
            price: Number(service.price) || 0,
            currency: service.currency || user?.primary_currency || 'RUB',
        });
        setSaveError(null);
        setIsEditing(true);
    };

    const handleSave = async () => {
        if (!service) return;
        if (!formData.name?.trim()) {
            setSaveError(t('addService.fillRequiredFields'));
            return;
        }

        setSaveError(null);
        setLoading(true);
        try {
            const payload = {
                name: formData.name.trim(),
                category: formData.category,
                end_date: formData.end_date,
                url: formData.url || null,
                login: formData.login || null,
                price: Number(formData.price) || 0,
                currency: formData.currency || 'RUB',
            };

            await fetchApi(`/api/services/${service.id}`, {
                method: 'PUT',
                body: JSON.stringify(payload),
            });

            hapticNotification('success');
            setIsEditing(false);
            onUpdate();
            onOpenChange(false);
        } catch (error: unknown) {
            console.error(error);
            hapticNotification('error');
            setSaveError(error instanceof Error ? error.message : 'Failed to save');
        } finally {
            setLoading(false);
        }
    };

    const handleArchiveToggle = async () => {
        if (!service) return;
        setActionError(null);
        setLoading(true);
        try {
            if (service.archived_at) {
                await unarchiveService(service.id);
            } else {
                await archiveService(service.id);
            }
            hapticNotification('success');
            onOpenChange(false);
        } catch (error: unknown) {
            console.error(error);
            hapticNotification('error');
            setActionError(error instanceof Error ? error.message : t('serviceDetails.archiveError'));
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async () => {
        if (!service || !confirm(t('common.confirmDelete'))) return;
        setActionError(null);
        setLoading(true);
        try {
            await fetchApi(`/api/services/${service.id}`, { method: 'DELETE' });
            hapticNotification('success');
            onUpdate();
            onOpenChange(false);
        } catch (error: unknown) {
            console.error(error);
            hapticNotification('error');
            setActionError(error instanceof Error ? error.message : t('serviceDetails.deleteError'));
        } finally {
            setLoading(false);
        }
    };

    const formatConverted = (amount: number, from: string) => {
        if (!user || !rates || !amount) return null;
        const to = user.primary_currency;
        if (from === to) return null;
        const fromRate = rates[from];
        const toRate = rates[to];
        if (!fromRate || !toRate) return null;
        const converted = (amount / fromRate) * toRate;
        return `≈ ${converted.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${to}`;
    };

    if (!service) return null;

    const isArchived = Boolean(service.archived_at);
    const originalEndDate = service.end_date ? String(service.end_date).slice(0, 10) : '';
    const fieldBaseClass = "apple-control h-12 w-full bg-white/[0.045] rounded-2xl border border-white/10 font-semibold text-base text-white px-4 focus:border-primary/60 focus:ring-1 focus:ring-primary/50 transition-all box-border appearance-none placeholder:text-slate-500";

    const handleCopyLogin = async () => {
        if (!service.login) return;
        await navigator.clipboard.writeText(service.login);
        hapticNotification('success');
        setCopiedLogin(true);
        setTimeout(() => setCopiedLogin(false), 1600);
    };

    return (
        <Dialog
            open={open}
            onOpenChange={(val) => {
                onOpenChange(val);
                if (!val) {
                    setActionError(null);
                    setCopiedLogin(false);
                    setTimeout(() => setIsEditing(false), 300);
                }
            }}
        >
            <DialogContent
                onOpenAutoFocus={(e) => e.preventDefault()}
                className="apple-sheet fixed left-[50%] top-[50%] z-50 flex w-[calc(100%-1.5rem)] max-w-[440px] max-h-[min(88dvh,calc(100dvh-1.5rem))] translate-x-[-50%] translate-y-[-50%] flex-col overflow-y-auto rounded-[1.75rem] border p-0 shadow-2xl focus:outline-none scrollbar-none animate-in zoom-in-95 duration-200"
            >
                <div className="p-5 sm:p-6 pb-3 shrink-0 relative z-10 pr-12">
                    <div className="flex items-center gap-2.5 mb-2">
                        <div className="w-8 h-8 rounded-xl bg-primary/12 border border-primary/15 flex items-center justify-center text-primary">
                            <AppIcon name={isEditing ? 'edit' : isArchived ? 'archive' : 'info'} className="text-[18px]" />
                        </div>
                        <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">
                            {isEditing
                                ? t('serviceDetails.editTitle')
                                : isArchived
                                    ? t('serviceDetails.archivedStatus')
                                    : t('common.currentStatus')}
                        </span>
                    </div>
                    <DialogTitle className="text-xl sm:text-2xl font-bold tracking-tight text-white break-words leading-snug">
                        {isEditing ? t('serviceDetails.editTitle') : service.name}
                    </DialogTitle>
                </div>

                <div className="p-5 sm:p-6 pt-2 space-y-5 relative z-10">
                    {isEditing ? (
                        <div className="space-y-4 pb-1 animate-in fade-in slide-in-from-bottom-2 duration-200">
                            <div className="space-y-1.5">
                                <Label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 ml-1">{t('addService.nameDetails')}</Label>
                                <Input value={formData.name || ''} className={fieldBaseClass} onChange={(e) => setFormData({ ...formData, name: e.target.value })} />
                            </div>

                            <div className="space-y-4">
                                <div className="space-y-1.5">
                                    <Label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 ml-1">{t('addService.category')}</Label>
                                    <Select value={formData.category || 'other'} onValueChange={(v) => setFormData({ ...formData, category: v })}>
                                        <SelectTrigger className={fieldBaseClass}><SelectValue /></SelectTrigger>
                                        <SelectContent className="apple-material border-white/10 rounded-2xl shadow-2xl z-[600] p-1.5">
                                            {CATEGORY_LIST.map((catId) => (
                                                <SelectItem key={catId} value={catId} className="font-semibold text-base py-2.5 rounded-xl focus:bg-white/10 transition-colors cursor-pointer px-3.5 text-white">
                                                    <div className="flex items-center gap-3">
                                                        <AppIcon name={CATEGORY_ICONS[catId]} className="text-slate-400 text-[20px]" />
                                                        <span>{t(`addService.categories.${catId}`)}</span>
                                                    </div>
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="grid grid-cols-1 min-[23rem]:grid-cols-2 gap-3.5">
                                    <div className="space-y-1.5">
                                        <div className="flex items-center justify-between gap-2 ml-1">
                                            <Label className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{t('addService.date')}</Label>
                                            {originalEndDate && formData.end_date !== originalEndDate && (
                                                <button
                                                    type="button"
                                                    onClick={() => setFormData({ ...formData, end_date: originalEndDate })}
                                                    className="text-[10px] font-semibold text-primary hover:underline whitespace-nowrap"
                                                >
                                                    {lang === 'ru' ? 'Было: ' : 'Was: '}{formatDisplayDate(originalEndDate, lang)}
                                                </button>
                                            )}
                                        </div>
                                        <Input type="date" className={cn(fieldBaseClass, "[color-scheme:dark]")} value={formData.end_date || ''} onChange={(e) => setFormData({ ...formData, end_date: e.target.value })} />
                                    </div>
                                    <div className="space-y-1.5 group">
                                        <Label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 ml-1">{t('addService.price')}</Label>
                                        <div className="relative">
                                            <Input type="number" inputMode="decimal" className={cn(fieldBaseClass, "pr-16 font-semibold")} value={formData.price || ""} onChange={(e) => setFormData({ ...formData, price: parseFloat(e.target.value) || 0 })} />
                                            <div className="absolute right-0 top-0 h-full">
                                                <select aria-label={t('settings.currencyLabel')} className="h-full bg-transparent border-none text-primary font-bold text-xs pr-3.5 pl-2 focus:ring-0 outline-none appearance-none cursor-pointer" value={formData.currency || 'RUB'} onChange={(e) => setFormData({ ...formData, currency: e.target.value })}>
                                                    {SUPPORTED_CURRENCIES.map((c) => <option key={c} value={c} className="bg-surface-dark">{c}</option>)}
                                                </select>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                {formData.price && formData.price > 0 ? (
                                    <p className="text-[11px] font-semibold text-emerald-400/80 pl-1 text-right tabular-nums">
                                        {formatConverted(formData.price, formData.currency || 'RUB')}
                                    </p>
                                ) : null}
                            </div>

                            <div className="space-y-3.5 pt-3.5 border-t border-white/8">
                                <div className="space-y-1.5"><Label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 ml-1">{t('addService.url')}</Label><Input value={formData.url || ''} className={fieldBaseClass} placeholder={t('addService.urlPlaceholder')} onChange={(e) => setFormData({ ...formData, url: e.target.value })} /></div>
                                <div className="space-y-1.5"><Label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 ml-1">{t('addService.login')}</Label><Input value={formData.login || ''} className={fieldBaseClass} placeholder={t('addService.loginPlaceholder')} onChange={(e) => setFormData({ ...formData, login: e.target.value })} /></div>
                            </div>

                            {saveError && <div role="alert" className="px-4 py-3 rounded-2xl bg-red-500/10 border border-red-500/20 text-sm text-red-300 font-medium">{saveError}</div>}

                            <div className="pt-3 flex flex-col gap-2">
                                <Button className="h-12 w-full rounded-2xl font-semibold text-sm bg-primary text-white shadow-lg shadow-primary/20 transition-all active:scale-[0.98]" onClick={handleSave} disabled={loading}>{loading ? t('addService.saving') : t('addService.finish')}</Button>
                                <button type="button" className="h-11 rounded-2xl font-semibold text-xs text-slate-400 hover:text-white hover:bg-white/5 transition-all active:scale-[0.98] outline-none" onClick={() => setIsEditing(false)} disabled={loading}>{t('addService.cancel')}</button>
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-200 pb-1">
                            <div className="grid grid-cols-1 min-[23rem]:grid-cols-2 gap-3">
                                <div className="bg-white/[0.04] rounded-2xl p-4 border border-white/8 space-y-1.5">
                                    <div className="flex items-center gap-1.5 text-slate-400"><AppIcon name="category" className="text-[15px]" /><span className="text-[10px] font-bold uppercase tracking-wider">{t('addService.category')}</span></div>
                                    <div className="font-semibold text-sm text-white truncate">{t(`addService.categories.${service.category.toLowerCase()}`)}</div>
                                </div>
                                <div className="bg-white/[0.04] rounded-2xl p-4 border border-white/8 space-y-1.5">
                                    <div className="flex items-center gap-1.5 text-slate-400"><AppIcon name="calendar_month" className="text-[15px]" /><span className="text-[10px] font-bold uppercase tracking-wider">{t('addService.date')}</span></div>
                                    <div className="font-semibold text-sm text-white tabular-nums">{formatDisplayDate(service.end_date, lang)}</div>
                                </div>
                                {service.price > 0 && (
                                    <div className="bg-white/[0.04] rounded-2xl p-4 border border-white/8 space-y-1.5 min-[23rem]:col-span-2">
                                        <div className="flex items-center gap-1.5 text-slate-400"><AppIcon name="payments" className="text-[15px]" /><span className="text-[10px] font-bold uppercase tracking-wider">{t('addService.price')}</span></div>
                                        <div className="flex flex-wrap items-baseline gap-2.5">
                                            <div className="font-bold text-xl text-white tabular-nums">{Number(service.price).toLocaleString()} <span className="text-xs font-semibold text-slate-400 uppercase">{service.currency}</span></div>
                                            {service.currency !== user?.primary_currency && (
                                                <div className="text-xs font-semibold text-emerald-400/80 tabular-nums">{formatConverted(service.price, service.currency)}</div>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>

                            {(service.url || service.login) && (
                                <div className="space-y-3">
                                    {service.url && (
                                        <a
                                            href={service.url.startsWith('http') ? service.url : undefined}
                                            target={service.url.startsWith('http') ? '_blank' : undefined}
                                            rel={service.url.startsWith('http') ? 'noopener noreferrer' : undefined}
                                            aria-label={service.url.startsWith('http') ? `Open ${service.url}` : undefined}
                                            className={cn(
                                                "group bg-white/[0.035] rounded-2xl border border-white/8 p-4 flex items-center justify-between gap-3 hover:bg-white/[0.06] hover:border-white/14 active:scale-[0.99] transition-all duration-200 overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-primary",
                                                service.url.startsWith('http') ? "cursor-pointer" : "cursor-default",
                                            )}
                                        >
                                            <div className="flex items-center gap-3.5 min-w-0">
                                                <div className="w-10 h-10 rounded-xl bg-blue-500/12 flex items-center justify-center shrink-0"><AppIcon name="link" className="text-[20px] text-blue-400" /></div>
                                                <div className="min-w-0">
                                                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">URL</div>
                                                    <div className="content-wrap line-clamp-2 text-sm font-semibold text-white">{service.url.replace(/^https?:\/\//, '')}</div>
                                                </div>
                                            </div>
                                            {service.url.startsWith('http') && <AppIcon name="open_in_new" className="text-slate-400 group-hover:text-white transition-colors shrink-0" />}
                                        </a>
                                    )}
                                    {service.login && (
                                        <div className="bg-white/[0.035] rounded-2xl border border-white/8 p-4 flex items-center justify-between gap-3 group overflow-hidden hover:border-white/14 transition-all duration-200">
                                            <div className="flex items-center gap-3.5 min-w-0">
                                                <div className="w-10 h-10 rounded-xl bg-purple-500/12 flex items-center justify-center shrink-0"><AppIcon name="person" className="text-[20px] text-purple-400" /></div>
                                                <div className="min-w-0">
                                                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">{t('addService.login')}</div>
                                                    <div className="content-wrap line-clamp-2 text-sm font-mono font-semibold text-slate-200 select-all">{service.login}</div>
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                aria-label={lang === 'ru' ? 'Скопировать логин' : 'Copy login'}
                                                className={cn(
                                                    "shrink-0 min-h-10 min-w-10 flex items-center justify-center rounded-xl transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary",
                                                    copiedLogin ? "bg-emerald-500/15 text-emerald-400" : "text-slate-400 hover:text-white hover:bg-white/5",
                                                )}
                                                onClick={() => void handleCopyLogin()}
                                            >
                                                <AppIcon name={copiedLogin ? 'check' : 'content_copy'} className="text-[18px]" />
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )}

                            {actionError && (
                                <div role="alert" className="px-4 py-3 rounded-2xl bg-red-500/10 border border-red-500/20 text-sm text-red-300 font-medium">
                                    {actionError}
                                </div>
                            )}

                            <div className="pt-4 border-t border-white/8 flex flex-row gap-2.5">
                                <Button
                                    variant="ghost"
                                    aria-label={t('common.deleteSelected')}
                                    className="h-12 w-12 rounded-2xl p-0 hover:bg-red-500/12 hover:border-red-500/40 text-red-400 transition-all active:scale-95 border border-white/8 lucide-trash-2"
                                    onClick={handleDelete}
                                    disabled={loading}
                                >
                                    <AppIcon name="delete" className="text-[20px]" />
                                </Button>
                                <Button
                                    variant="secondary"
                                    className="h-12 px-4 rounded-2xl font-semibold text-sm"
                                    onClick={handleArchiveToggle}
                                    disabled={loading}
                                >
                                    <AppIcon name={isArchived ? 'archive_restore' : 'archive'} className="text-[18px]" />
                                    {isArchived ? t('serviceDetails.restore') : t('serviceDetails.archive')}
                                </Button>
                                {!isArchived && (
                                    <Button
                                        className="flex-1 h-12 rounded-2xl font-semibold text-sm bg-white text-black hover:bg-slate-200 active:scale-[0.98] shadow-lg transition-all"
                                        onClick={enterEditMode}
                                        disabled={loading}
                                    >
                                        {t('serviceDetails.edit')}
                                    </Button>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}
