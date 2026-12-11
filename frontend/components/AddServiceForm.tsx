"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useRouter } from "next/navigation";
import { fetchApi, hapticNotification, setClosingConfirmation } from "@/lib/api";
import { useServices } from "@/lib/services-context";
import { AppIcon } from "@/components/ui/AppIcon";
import { getNextMonthIsoDate } from "@/lib/date";
import { SUPPORTED_CURRENCIES } from "@/lib/currencies";
import { CATEGORY_ICONS, CATEGORY_LIST } from "@/lib/categories";

type Mode = 'manual' | 'auto';

interface DomainResult {
    domain: string;
    expirationDate: string | null;
    registrar: string | null;
    success: boolean;
}

type BulkPreviewAction = 'created' | 'updated' | 'unchanged' | 'not_found';

interface BulkPreviewDomain extends DomainResult {
    action: BulkPreviewAction;
    currentEndDate?: string;
}

export function AddServiceForm({ onCancel, onSuccess }: { onCancel?: () => void; onSuccess?: () => void }) {
    const { refreshServices, ensureRates, services, user, rates } = useServices();
    const [mode, setMode] = useState<Mode>('manual');
    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [lookupError, setLookupError] = useState<string | null>(null);
    const { t } = useI18n();
    const router = useRouter();
    const currencyTouched = useRef(false);

    // Single mode state
    const [formData, setFormData] = useState(() => ({
        name: "",
        category: "",
        end_date: typeof window !== 'undefined' ? getNextMonthIsoDate() : '',
        url: "",
        login: "",
        price: 0,
        currency: user?.primary_currency || "RUB",
    }));

    // Bulk mode state
    const [bulkText, setBulkText] = useState("");
    const [pendingDomains, setPendingServices] = useState<DomainResult[]>([]);
    const [isChecking, setIsChecking] = useState(false);
    const lookupController = useRef<AbortController | null>(null);

    useEffect(() => {
        void ensureRates();
        return () => lookupController.current?.abort();
    }, [ensureRates]);

    useEffect(() => {
        if (user?.primary_currency && !currencyTouched.current) {
            setFormData((prev) => (prev.currency === user.primary_currency ? prev : { ...prev, currency: user.primary_currency }));
        }
    }, [user?.primary_currency]);

    useEffect(() => {
        const isDirty = Boolean(formData.name.trim() || bulkText.trim() || pendingDomains.length > 0) && !success;
        setClosingConfirmation(isDirty);
        return () => setClosingConfirmation(false);
    }, [formData.name, bulkText, pendingDomains.length, success]);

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

    const normalizeDomainName = (name: string) => name.trim().toLowerCase().replace(/\.$/, '');
    const normalizeDateValue = (value: string) => value.trim().split('T')[0];

    const extractDomains = (text: string) => {
        const domainRegex = /(?:[a-z0-9а-яё](?:[a-z0-9а-яё-]{0,61}[a-z0-9а-яё])?\.)+[a-zа-яё]{2,}/gi;
        const matches = text.match(domainRegex);
        if (!matches) return [];
        return Array.from(new Set(matches.map((d) => d.toLowerCase()))).slice(0, 20);
    };

    const previewDomains = useMemo<BulkPreviewDomain[]>(() => {
        const existingDomainServices = services.filter((service) => service.category === 'domain');
        const existingByName = new Map(
            existingDomainServices.map((service) => [
                normalizeDomainName(service.name),
                normalizeDateValue(service.end_date),
            ]),
        );

        return pendingDomains.map((domain) => {
            if (!domain.success || !domain.expirationDate) {
                return { ...domain, action: 'not_found' };
            }

            const currentEndDate = existingByName.get(normalizeDomainName(domain.domain));
            if (!currentEndDate) {
                return { ...domain, action: 'created' };
            }

            const desiredEndDate = normalizeDateValue(domain.expirationDate);
            if (normalizeDateValue(currentEndDate) === desiredEndDate) {
                return { ...domain, action: 'unchanged', currentEndDate };
            }

            return { ...domain, action: 'updated', currentEndDate };
        });
    }, [pendingDomains, services]);

    const previewCounts = useMemo(() => {
        return previewDomains.reduce(
            (acc, domain) => {
                acc[domain.action] += 1;
                return acc;
            },
            { created: 0, updated: 0, unchanged: 0, not_found: 0 },
        );
    }, [previewDomains]);

    const saveCount = pendingDomains.filter((d) => d.success).length;

    const previewActionLabel = (action: BulkPreviewAction) => {
        if (action === 'created') return t('addService.previewCreatedTag');
        if (action === 'updated') return t('addService.previewUpdatedTag');
        if (action === 'unchanged') return t('addService.previewUnchangedTag');
        return t('addService.previewNotFoundTag');
    };

    const handleLookup = async () => {
        setLookupError(null);
        const domains = extractDomains(bulkText);
        if (domains.length === 0) {
            setLookupError(t('addService.noDomainsFound'));
            return;
        }
        lookupController.current?.abort();
        const controller = new AbortController();
        lookupController.current = controller;
        setIsChecking(true);
        try {
            const results = await fetchApi("/api/domains/lookup", {
                method: "POST",
                body: JSON.stringify({ domains }),
                signal: controller.signal,
                timeoutMs: 45_000,
            });
            if (!controller.signal.aborted) {
                setPendingServices(results);
                hapticNotification('success');
            }
        } catch (error) {
            if (!controller.signal.aborted) {
                console.error(error);
                hapticNotification('error');
                setLookupError(error instanceof Error ? error.message : t('addService.lookupError'));
            }
        } finally {
            if (lookupController.current === controller) {
                lookupController.current = null;
                setIsChecking(false);
            }
        }
    };

    const handleBulkSave = async () => {
        const valid = pendingDomains.filter((d) => d.success && d.expirationDate);
        if (valid.length === 0) return;
        setSubmitError(null);
        setLoading(true);
        try {
            await fetchApi("/api/services/bulk", {
                method: "POST",
                body: JSON.stringify({
                    services: valid.map((d) => ({
                        name: d.domain,
                        end_date: d.expirationDate,
                        url: d.registrar || "RDAP",
                        category: "domain",
                        price: 0,
                        currency: user?.primary_currency || "RUB",
                    })),
                }),
            });
            window.Telegram?.WebApp?.hideKeyboard?.();
            hapticNotification('success');
            setSuccess(true);
            void refreshServices(true);
            setTimeout(() => {
                if (onSuccess) onSuccess();
                else router.push('/');
            }, 1500);
        } catch (error) {
            hapticNotification('error');
            setSubmitError(error instanceof Error ? error.message : t('addService.error'));
            setLoading(false);
        }
    };

    const handleSubmitSingle = async () => {
        if (!formData.name.trim() || !formData.end_date) return;
        setSubmitError(null);
        setLoading(true);
        try {
            await fetchApi("/api/services", {
                method: "POST",
                body: JSON.stringify({
                    ...formData,
                    name: formData.name.trim(),
                    category: formData.category || 'other',
                }),
            });
            window.Telegram?.WebApp?.hideKeyboard?.();
            hapticNotification('success');
            setSuccess(true);
            void refreshServices(true);
            setTimeout(() => {
                if (onSuccess) onSuccess();
                else router.push('/');
            }, 1500);
        } catch (error) {
            hapticNotification('error');
            setSubmitError(error instanceof Error ? error.message : t('addService.error'));
            setLoading(false);
        }
    };

    if (success) {
        return (
            <div className="flex flex-col items-center justify-center space-y-8 py-32 animate-in fade-in zoom-in duration-200">
                <div className="w-24 h-24 bg-emerald-500 rounded-3xl flex items-center justify-center shadow-2xl shadow-emerald-500/20">
                    <AppIcon name="check_circle" className="text-white text-5xl" />
                </div>
                <div className="space-y-2 text-center px-6">
                    <h3 className="text-2xl font-black tracking-tight text-white">{t('addService.success')}</h3>
                    <p className="text-slate-500 text-[10px] font-black uppercase tracking-[0.2em]">{t('addService.systemSync')}</p>
                </div>
            </div>
        );
    }

    const fieldBaseClass = "apple-control h-12 w-full bg-white/[0.045] rounded-2xl border border-white/10 text-slate-50 px-4 focus:border-primary/60 focus:ring-1 focus:ring-primary/50 transition-all box-border appearance-none placeholder:text-slate-500";

    return (
        <div className="w-full max-w-md mx-auto animate-in fade-in duration-150 pb-2 pt-3 box-border">
            <header className="mb-6 flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-primary/12 border border-primary/15 flex items-center justify-center text-primary">
                    <AppIcon name="add_circle" className="text-[22px]" />
                </div>
                <h1 className="text-xl font-bold tracking-tight text-white leading-tight">{t('addService.title')}</h1>
            </header>

            <div className="space-y-5">
                <div className="space-y-2 group">
                    <Label htmlFor="category" className="text-[11px] font-bold uppercase tracking-wider text-slate-400 ml-1">{t('addService.category')} <span className="text-primary">*</span></Label>
                    <Select
                        value={formData.category}
                        onValueChange={(v) => {
                            setFormData({ ...formData, category: v });
                            if (v !== 'domain') setMode('manual');
                        }}
                    >
                        <SelectTrigger id="category" className={fieldBaseClass}>
                            <SelectValue placeholder={t('addService.selectCategory')} />
                        </SelectTrigger>
                        <SelectContent className="apple-material border-white/10 rounded-2xl shadow-xl">
                            {CATEGORY_LIST.map((cat) => (
                                <SelectItem key={cat} value={cat} className="text-slate-50 py-3 rounded-xl focus:bg-white/10 transition-colors cursor-pointer px-4">
                                    <div className="flex items-center gap-3">
                                        <AppIcon name={CATEGORY_ICONS[cat]} className="text-[20px] opacity-70" />
                                        <span className="text-base font-medium">{t(`addService.categories.${cat}`)}</span>
                                    </div>
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>

                {formData.category === 'domain' && (
                    <div className="apple-material-subtle flex p-1 rounded-2xl animate-in fade-in zoom-in duration-300">
                        {['manual', 'auto'].map((m) => (
                            <button
                                key={m}
                                type="button"
                                onClick={() => {
                                    setMode(m as Mode);
                                    setPendingServices([]);
                                    setLookupError(null);
                                    setSubmitError(null);
                                }}
                                className={cn(
                                    "flex-1 py-2.5 rounded-xl text-[11px] font-bold uppercase tracking-[0.12em] transition-all duration-200 active:scale-[0.98]",
                                    (m === 'manual' ? mode === 'manual' : mode === 'auto') ? "bg-primary text-white shadow-lg" : "text-slate-400 hover:text-white",
                                )}
                            >
                                {m === 'manual' ? t('addService.modeManual') : t('addService.modeAuto')}
                            </button>
                        ))}
                    </div>
                )}

                {mode === 'manual' ? (
                    <div className="space-y-5 animate-in fade-in duration-150">
                        <div className="space-y-2 group">
                            <Label htmlFor="name" className="text-[11px] font-bold uppercase tracking-wider text-slate-400 ml-1">{t('addService.nameDetails')} <span className="text-primary">*</span></Label>
                            <Input id="name" className={fieldBaseClass} placeholder={t('addService.namePlaceholder')} value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} />
                        </div>

                        <div className="grid grid-cols-1 min-[23rem]:grid-cols-2 gap-3.5">
                            <div className="space-y-2 group overflow-hidden">
                                <Label htmlFor="end_date" className="text-[11px] font-bold uppercase tracking-wider text-slate-400 ml-1">{t('addService.date')} <span className="text-primary">*</span></Label>
                                <Input id="end_date" type="date" className={cn(fieldBaseClass, "[color-scheme:dark] max-w-full")} value={formData.end_date} onChange={(e) => setFormData({ ...formData, end_date: e.target.value })} />
                            </div>
                            <div className="space-y-2 group">
                                <Label htmlFor="price" className="text-[11px] font-bold uppercase tracking-wider text-slate-400 ml-1">{t('addService.price')}</Label>
                                <div className="relative">
                                    <Input
                                        id="price"
                                        type="number"
                                        inputMode="decimal"
                                        className={cn(fieldBaseClass, "pr-16")}
                                        placeholder="0.00"
                                        value={formData.price || ""}
                                        onChange={(e) => setFormData({ ...formData, price: parseFloat(e.target.value) || 0 })}
                                    />
                                    <div className="absolute right-0 top-0 h-full">
                                        <select
                                            aria-label={t('settings.currencyLabel')}
                                            className="h-full bg-transparent border-none text-primary font-bold text-xs pr-3.5 pl-2 focus:ring-0 outline-none appearance-none cursor-pointer"
                                            value={formData.currency}
                                            onChange={(e) => {
                                                currencyTouched.current = true;
                                                setFormData({ ...formData, currency: e.target.value });
                                            }}
                                        >
                                            {SUPPORTED_CURRENCIES.map((c) => <option key={c} value={c} className="bg-surface-dark">{c}</option>)}
                                        </select>
                                    </div>
                                </div>
                                {formData.price > 0 && (
                                    <p className="text-[11px] font-semibold text-emerald-400/80 pl-1 tabular-nums">
                                        {formatConverted(formData.price, formData.currency)}
                                    </p>
                                )}
                            </div>
                        </div>

                        <div className="space-y-4 pt-4 border-t border-white/8">
                            <div className="space-y-2 group">
                                <Label htmlFor="url" className="text-[11px] font-bold uppercase tracking-wider text-slate-400 ml-1">{t('addService.url')}</Label>
                                <Input id="url" className={fieldBaseClass} placeholder={t('addService.urlPlaceholder')} value={formData.url} onChange={(e) => setFormData({ ...formData, url: e.target.value })} />
                            </div>
                            <div className="space-y-2 group">
                                <Label htmlFor="login" className="text-[11px] font-bold uppercase tracking-wider text-slate-400 ml-1">{t('addService.login')}</Label>
                                <Input id="login" className={fieldBaseClass} placeholder={t('addService.loginPlaceholder')} value={formData.login} onChange={(e) => setFormData({ ...formData, login: e.target.value })} />
                            </div>
                        </div>

                        {submitError && (
                            <div role="alert" className="rounded-2xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm font-medium text-red-300">
                                {submitError}
                            </div>
                        )}

                        <div className="pt-2">
                            <Button className="w-full h-12 bg-primary hover:bg-primary/90 text-white rounded-2xl text-sm font-semibold shadow-lg shadow-primary/20 transition-all active:scale-[0.98] disabled:opacity-50" onClick={handleSubmitSingle} disabled={!formData.name.trim() || !formData.end_date || loading}>
                                {loading && <AppIcon name="progress_activity" className="animate-spin mr-2" />}
                                {loading ? t('addService.saving') : t('addService.finish')}
                            </Button>
                        </div>
                    </div>
                ) : (
                    <div className="space-y-6 animate-in fade-in duration-150">
                        {pendingDomains.length === 0 ? (
                            <div className="space-y-6">
                                <div className="space-y-3">
                                    <p className="text-slate-400 text-[11px] leading-relaxed bg-primary/5 p-4 rounded-xl border border-primary/10">{t('addService.bulkInstructions')}</p>
                                    <textarea
                                        className="apple-control w-full min-h-[160px] bg-white/[0.04] rounded-[0.9rem] border border-white/10 font-medium text-white p-4 focus:ring-1 focus:ring-primary/60 transition-all outline-none text-sm leading-relaxed scrollbar-none box-border"
                                        placeholder={t('addService.bulkPlaceholder')}
                                        value={bulkText}
                                        onChange={(e) => {
                                            lookupController.current?.abort();
                                            lookupController.current = null;
                                            setIsChecking(false);
                                            setLookupError(null);
                                            setPendingServices([]);
                                            setBulkText(e.target.value);
                                        }}
                                    />
                                </div>
                                {lookupError && (
                                    <div role="alert" className="rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm font-medium text-red-300">
                                        {lookupError}
                                    </div>
                                )}
                                <Button className="w-full h-12 bg-primary text-white hover:bg-primary/90 rounded-xl text-sm font-semibold shadow-lg transition-all active:scale-[0.98] disabled:opacity-50" onClick={handleLookup} disabled={!bulkText.trim() || isChecking}>
                                    {isChecking && <AppIcon name="progress_activity" className="animate-spin mr-2" />}
                                    {isChecking ? t('addService.analyzing') : t('addService.lookup')}
                                </Button>
                            </div>
                        ) : (
                            <div className="space-y-6 animate-in fade-in duration-150">
                                <div className="flex flex-wrap items-center justify-between gap-3 px-1">
                                    <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-white/40">{t('addService.foundCount', { count: pendingDomains.length })}</h3>
                                    <div className="flex flex-wrap justify-end gap-2">
                                        <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-[9px] font-black uppercase tracking-[0.16em] text-emerald-400">
                                            {t('addService.previewCreated', { count: previewCounts.created })}
                                        </span>
                                        <span className="rounded-full border border-amber-500/20 bg-amber-500/10 px-2.5 py-1 text-[9px] font-black uppercase tracking-[0.16em] text-amber-300">
                                            {t('addService.previewUpdated', { count: previewCounts.updated })}
                                        </span>
                                        <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[9px] font-black uppercase tracking-[0.16em] text-slate-300">
                                            {t('addService.previewUnchanged', { count: previewCounts.unchanged })}
                                        </span>
                                        {previewCounts.not_found > 0 && (
                                            <span className="rounded-full border border-red-500/20 bg-red-500/10 px-2.5 py-1 text-[9px] font-black uppercase tracking-[0.16em] text-red-300">
                                                {t('addService.previewNotFound', { count: previewCounts.not_found })}
                                            </span>
                                        )}
                                    </div>
                                    <button type="button" onClick={() => setPendingServices([])} className="text-[10px] font-black uppercase tracking-[0.2em] text-primary underline">{t('addService.clear')}</button>
                                </div>
                                <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1 scrollbar-none">
                                    {previewDomains.map((d, i) => (
                                        <div key={i} data-testid="domain-preview-row" className="apple-card p-3 rounded-xl flex items-center justify-between gap-4">
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-2 min-w-0">
                                                    <p className="font-bold text-sm text-white truncate">{d.domain}</p>
                                                    <span
                                                        data-testid="domain-preview-action"
                                                        className={cn(
                                                            "shrink-0 rounded-full border px-2 py-0.5 text-[8px] font-black uppercase tracking-[0.18em] whitespace-nowrap",
                                                            d.action === 'created' && "border-emerald-500/20 bg-emerald-500/10 text-emerald-400",
                                                            d.action === 'updated' && "border-amber-500/20 bg-amber-500/10 text-amber-300",
                                                            d.action === 'unchanged' && "border-white/10 bg-white/5 text-slate-300",
                                                            d.action === 'not_found' && "border-red-500/20 bg-red-500/10 text-red-300",
                                                        )}
                                                    >
                                                        {previewActionLabel(d.action)}
                                                    </span>
                                                </div>
                                                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-tight mt-0.5">
                                                    {d.success && d.expirationDate
                                                        ? `${d.expirationDate} • ${d.registrar}`
                                                        : t('addService.statusNotFound')}
                                                </p>
                                            </div>
                                            <div className="flex shrink-0 items-center justify-end">
                                                <div className={cn("w-2 h-2 rounded-full shadow-lg", d.success ? "bg-emerald-500 shadow-emerald-500/20" : "bg-red-500 shadow-red-500/20")} />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                                {submitError && (
                                    <div role="alert" className="rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm font-medium text-red-300">
                                        {submitError}
                                    </div>
                                )}
                                <div className="pt-2 space-y-3">
                                    <Button className="w-full h-12 bg-white text-black hover:bg-white/90 rounded-xl text-sm font-bold shadow-lg transition-all active:scale-[0.98] disabled:opacity-50" onClick={handleBulkSave} disabled={loading || saveCount === 0}>
                                        {loading && <AppIcon name="progress_activity" className="animate-spin mr-2" />}
                                        {t('addService.saveFound', { count: saveCount })}
                                    </Button>
                                    <Button variant="ghost" className="w-full h-10 text-slate-500 hover:text-white transition-all text-xs font-bold uppercase tracking-widest" onClick={() => setPendingServices([])}>{t('addService.back')}</Button>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                <Button variant="ghost" className="w-full h-12 text-slate-500 hover:text-white hover:bg-white/5 rounded-xl font-medium transition-all duration-200 active:scale-[0.98]" onClick={onCancel || (() => router.back())} disabled={loading || isChecking}>
                    {t('addService.cancel')}
                </Button>
            </div>
        </div>
    );
}
