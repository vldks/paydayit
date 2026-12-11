"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import { API_BASE_URL, fetchApi, getTelegramUser, hapticNotification, type TelegramUser } from "@/lib/api";
import { useServices } from "@/lib/services-context";
import { AppIcon } from "@/components/ui/AppIcon";
import type { FAQItemData } from "@/lib/i18n";
import type { ApiTokenRecord, CreateApiTokenResponse } from "@/lib/types";
import { SUPPORTED_CURRENCIES, formatCurrencyOption } from "@/lib/currencies";
import { LEGAL_DOCUMENTS, type LegalDocKey } from "@/lib/legal";

const FAQItem = ({ item, isOpen, onClick }: { item: FAQItemData; isOpen: boolean; onClick: () => void }) => (
    <div className={cn("group transition-[background-color,border-color,box-shadow] duration-200 overflow-hidden bg-white/[0.035] border border-white/8 rounded-2xl mb-2.5", isOpen && "bg-white/[0.07] border-primary/25 shadow-lg")}>
        <button type="button" onClick={onClick} className="w-full flex items-start justify-between p-4 text-left active:scale-[0.99] transition-all outline-none gap-3 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
            <span className={cn("text-[14px] font-semibold leading-snug transition-colors", isOpen ? "text-primary" : "text-white/95 group-hover:text-white")}>{item.q}</span>
            <AppIcon name="expand_more" className={cn("text-slate-400 transition-transform duration-200 mt-0.5 shrink-0", isOpen && "rotate-180 text-primary")} />
        </button>
        {isOpen && (
            <div className="px-4 pb-4 animate-in fade-in slide-in-from-top-1 duration-200">
                <div className="p-3.5 rounded-xl bg-black/25 border-l-2 border-primary/50">
                    <p className="text-[13px] text-slate-300 leading-relaxed whitespace-pre-wrap">
                        {item.a}
                    </p>
                </div>
            </div>
        )}
    </div>
);

export default function SettingsPage() {
    const { lang, setLang, t } = useI18n();
    const { services, user, updateSettings } = useServices();
    const [tgUser, setTgUser] = useState<TelegramUser | null>(null);
    const [activeFaq, setActiveFaq] = useState<number | null>(null);
    const [activeLegalDoc, setActiveLegalDoc] = useState<LegalDocKey | null>(null);
    const [isTestingNotification, setIsTestingNotification] = useState(false);
    const [testFeedback, setTestFeedback] = useState<{ ok: boolean; text: string } | null>(null);

    // Personal API Tokens (AI Agent / MCP)
    const [tokens, setTokens] = useState<ApiTokenRecord[]>([]);
    const [tokensLoading, setTokensLoading] = useState(true);
    const [tokensError, setTokensError] = useState<string | null>(null);
    const [createTokenOpen, setCreateTokenOpen] = useState(false);
    const [tokenName, setTokenName] = useState("Antigravity");
    const [tokenScope, setTokenScope] = useState<'services:write' | 'services:read'>('services:write');
    const [tokenExpiryDays, setTokenExpiryDays] = useState<number | null>(null);
    const [creatingToken, setCreatingToken] = useState(false);
    const [createdToken, setCreatedToken] = useState<CreateApiTokenResponse | null>(null);
    const [copiedField, setCopiedField] = useState<'token' | 'prompt' | 'mcp' | null>(null);

    const telegramName = tgUser?.first_name
        ? (tgUser.last_name ? `${tgUser.first_name} ${tgUser.last_name}` : tgUser.first_name)
        : t('settings.account');
    const telegramHandle = tgUser?.username
        ? `@${tgUser.username}`
        : user?.telegram_id
            ? `ID: ${user.telegram_id}`
            : 'Telegram Account';

    useEffect(() => {
        const timer = setTimeout(() => setTgUser(getTelegramUser()), 50);
        return () => clearTimeout(timer);
    }, []);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const list = (await fetchApi('/api/tokens')) as ApiTokenRecord[];
                if (!cancelled) {
                    setTokens(list);
                    setTokensError(null);
                }
            } catch (err) {
                console.warn('Could not fetch API tokens:', err);
                if (!cancelled) setTokensError(t('settings.agentLoadError'));
            } finally {
                if (!cancelled) setTokensLoading(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [t]);

    const handleTestNotification = async () => {
        setIsTestingNotification(true);
        setTestFeedback(null);
        try {
            await fetchApi('/api/notifications/test', {
                method: 'POST',
                body: JSON.stringify({ message: t('settings.testNotification') }),
            });
            hapticNotification('success');
            setTestFeedback({ ok: true, text: t('settings.testSent') });
        } catch (error) {
            console.error(error);
            hapticNotification('error');
            setTestFeedback({
                ok: false,
                text: error instanceof Error ? error.message : t('settings.testFailed'),
            });
        } finally {
            setIsTestingNotification(false);
        }
    };

    const handleCreateToken = async () => {
        if (!tokenName.trim()) return;
        setCreatingToken(true);
        setTokensError(null);
        try {
            const created = (await fetchApi('/api/tokens', {
                method: 'POST',
                body: JSON.stringify({
                    name: tokenName.trim(),
                    scope: tokenScope,
                    expires_in_days: tokenExpiryDays,
                }),
            })) as CreateApiTokenResponse;
            hapticNotification('success');
            setCreatedToken(created);
            setTokens((prev) => [created.record, ...prev]);
        } catch (err) {
            console.error(err);
            hapticNotification('error');
            setTokensError(err instanceof Error ? err.message : t('settings.agentLoadError'));
        } finally {
            setCreatingToken(false);
        }
    };

    const handleRevokeToken = async (id: string) => {
        if (!confirm(t('settings.agentRevokeConfirm'))) return;
        try {
            await fetchApi(`/api/tokens/${id}`, { method: 'DELETE' });
            hapticNotification('success');
            setTokens((prev) => prev.filter((item) => item.id !== id));
        } catch (err) {
            console.error(err);
            hapticNotification('error');
            setTokensError(err instanceof Error ? err.message : t('settings.agentLoadError'));
        }
    };

    const copyValue = async (value: string, field: 'token' | 'prompt' | 'mcp') => {
        await navigator.clipboard.writeText(value);
        hapticNotification('success');
        setCopiedField(field);
        setTimeout(() => setCopiedField(null), 1800);
    };

    const toggleLang = () => {
        const newLang = lang === 'en' ? 'ru' : 'en';
        setLang(newLang);
        void updateSettings({ language_code: newLang });
    };

    const handleCurrencyChange = (curr: string) => {
        void updateSettings({ primary_currency: curr });
    };

    const faqItems = t('settings.faqItems');
    const createdScope = createdToken?.record.scope ?? tokenScope;
    const hasWriteScope = createdScope === 'services:write';

    const agentPrompt = createdToken
        ? lang === 'ru'
            ? [
                  `Подключись к моему аккаунту PayDayIT (трекер сроков оплаты серверов, доменов и подписок).`,
                  ``,
                  `Endpoint MCP (Streamable HTTP): ${API_BASE_URL}/mcp`,
                  `Заголовок авторизации: Authorization: Bearer ${createdToken.token}`,
                  `Права токена: ${createdScope}`,
                  ``,
                  `Доступные MCP-инструменты:`,
                  `- list_services — список активных и архивных сервисов (фильтры: status, category, search, expiring_within_days)`,
                  `- get_service / get_account_summary — детали сервиса и сводка по расходам`,
                  `- lookup_domains — проверка дат окончания доменов через RDAP/WHOIS`,
                  ...(hasWriteScope
                      ? [
                            `- create_service / update_service / bulk_sync_domains — добавление и обновление дат, цен, URL и логинов`,
                            `- archive_service / unarchive_service — перенос в архив или возврат из архива`,
                            `- delete_service — окончательное удаление`,
                        ]
                      : []),
                  ``,
                  `Правила работы:`,
                  `1. Если нативный MCP недоступен, отправляй JSON-RPC 2.0 POST на ${API_BASE_URL}/mcp или REST-запросы на ${API_BASE_URL}/api/services с тем же заголовком Authorization: Bearer.`,
                  `2. Доступ строго ограничен моим аккаунтом (PostgreSQL RLS).`,
                  `3. Перед удалением (delete_service) обязательно спрашивай подтверждение; если сервис больше не оплачивается, используй archive_service.`,
              ].join('\n')
            : [
                  `Connect to my PayDayIT account (infrastructure, domains, and subscriptions expiry tracker).`,
                  ``,
                  `MCP Endpoint (Streamable HTTP): ${API_BASE_URL}/mcp`,
                  `Auth Header: Authorization: Bearer ${createdToken.token}`,
                  `Token Scope: ${createdScope}`,
                  ``,
                  `Available MCP tools:`,
                  `- list_services — list active or archived services (filters: status, category, search, expiring_within_days)`,
                  `- get_service / get_account_summary — service details and account totals`,
                  `- lookup_domains — check domain expiration dates via RDAP/WHOIS`,
                  ...(hasWriteScope
                      ? [
                            `- create_service / update_service / bulk_sync_domains — create or update expiry dates, prices, URLs, logins`,
                            `- archive_service / unarchive_service — move unused services to archive or restore them`,
                            `- delete_service — permanent deletion`,
                        ]
                      : []),
                  ``,
                  `Rules:`,
                  `1. If native Streamable HTTP MCP is unavailable, send JSON-RPC 2.0 POST requests to ${API_BASE_URL}/mcp or REST requests to ${API_BASE_URL}/api/services with the same Authorization: Bearer header.`,
                  `2. Access is strictly isolated to my account (PostgreSQL RLS).`,
                  `3. Always ask confirmation before calling delete_service; prefer archive_service for services I no longer pay for.`,
              ].join('\n')
        : '';

    const mcpHttpSnippet = createdToken
        ? JSON.stringify(
            {
                mcpServers: {
                    paydayit: {
                        url: `${API_BASE_URL}/mcp`,
                        headers: {
                            Authorization: `Bearer ${createdToken.token}`,
                        },
                    },
                },
            },
            null,
            2,
        )
        : '';

    const currentLegalDoc = activeLegalDoc ? LEGAL_DOCUMENTS[lang][activeLegalDoc] : null;

    return (
        <div className="app-page relative mx-auto flex h-full w-full max-w-md flex-col overflow-x-hidden animate-in fade-in duration-200">
            <header className="apple-material-subtle sticky top-0 z-20 -mx-1 flex items-center justify-between rounded-b-2xl px-2 py-2.5 border-b border-white/8">
                <button type="button" aria-label={lang === 'ru' ? 'Назад' : 'Back'} onClick={() => window.history.back()} className="flex size-11 items-center justify-center rounded-full text-primary active:bg-white/10 transition-colors focus-visible:ring-2 focus-visible:ring-primary">
                    <AppIcon name="arrow_back_ios_new" className="text-[22px]" />
                </button>
                <h1 className="text-base font-semibold text-white">{t('settings.title')}</h1>
                <div className="size-11" aria-hidden="true" />
            </header>

            <main className="flex-1 pt-4 pb-2">
                <div className="mb-4 flex items-center gap-3.5 px-0.5">
                    <div className="size-12 shrink-0 overflow-hidden rounded-full border border-white/12 bg-surface-card flex items-center justify-center">
                        {tgUser?.photo_url ? <Image src={tgUser.photo_url} alt="" width={48} height={48} unoptimized className="h-full w-full object-cover" /> : <AppIcon name="person" className="text-white/60" />}
                    </div>
                    <div className="flex flex-col min-w-0">
                        <h2 className="text-base font-bold text-white truncate">{telegramName}</h2>
                        <p className="text-xs font-medium text-slate-400 truncate">{telegramHandle}</p>
                    </div>
                </div>

                <div className="mb-5 flex items-center justify-between px-0.5">
                    <div className="flex items-center gap-2">
                        <div className="flex h-9 items-center rounded-xl bg-white/[0.06] p-0.5 border border-white/8">
                            <button type="button" aria-pressed={lang === 'ru'} onClick={() => lang !== 'ru' && toggleLang()} className={cn("flex h-full items-center px-3 rounded-[0.6rem] text-[11px] font-bold transition-all", lang === 'ru' ? "bg-primary text-white shadow-sm" : "text-slate-400 hover:text-white")}>РУС</button>
                            <button type="button" aria-pressed={lang === 'en'} onClick={() => lang !== 'en' && toggleLang()} className={cn("flex h-full items-center px-3 rounded-[0.6rem] text-[11px] font-bold transition-all", lang === 'en' ? "bg-primary text-white shadow-sm" : "text-slate-400 hover:text-white")}>ENG</button>
                        </div>
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">{services.length} {t('settings.activeServices')}</div>
                </div>

                <div className="mb-5">
                    <h3 className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{t('settings.preferences')}</h3>
                    <div className="apple-card overflow-hidden rounded-[1.25rem] divide-y divide-white/8">
                        <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <div className="flex size-8 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-400">
                                    <AppIcon name="payments" className="text-[20px]" />
                                </div>
                                <span className="text-[14px] font-medium text-white">{t('settings.currencyLabel')}</span>
                            </div>
                            <select
                                aria-label={t('settings.currencyLabel')}
                                className="min-h-10 bg-white/[0.06] border border-white/8 text-[13px] font-semibold text-primary rounded-xl px-3 py-1 outline-none focus:ring-2 focus:ring-primary/50 appearance-none text-right cursor-pointer"
                                value={user?.primary_currency || 'RUB'}
                                onChange={(e) => handleCurrencyChange(e.target.value)}
                            >
                                {SUPPORTED_CURRENCIES.map((c) => (
                                    <option key={c} value={c} className="bg-surface-dark text-white">
                                        {formatCurrencyOption(c)}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <button type="button" disabled={isTestingNotification} className="w-full flex items-center justify-between px-4 py-3 text-left active:bg-white/5 transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary disabled:opacity-60" onClick={handleTestNotification}>
                            <div className="flex items-center gap-3">
                                <div className="flex size-8 items-center justify-center rounded-xl bg-blue-500/12 text-primary">
                                    <AppIcon name="notifications" className={cn("text-[20px]", isTestingNotification && "animate-pulse")} />
                                </div>
                                <span className="text-[14px] font-medium text-white">{t('settings.telegramAlerts')}</span>
                            </div>
                            <div className="flex items-center gap-1.5 text-slate-400">
                                <span className="text-[13px] font-medium">{t('settings.testButton')}</span>
                                <AppIcon name="chevron_right" className="text-[18px]" />
                            </div>
                        </button>
                    </div>
                    {testFeedback && (
                        <p role="status" className={cn("mt-2 px-2 text-xs font-medium", testFeedback.ok ? "text-emerald-400" : "text-red-400")}>
                            {testFeedback.text}
                        </p>
                    )}
                </div>

                {/* AI Agent / MCP & API Tokens */}
                <div className="mb-5">
                    <div className="flex items-center justify-between mb-2 px-1">
                        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{t('settings.agentTitle')}</h3>
                        <Dialog
                            open={createTokenOpen}
                            onOpenChange={(open) => {
                                setCreateTokenOpen(open);
                                if (!open) {
                                    setCreatedToken(null);
                                    setCopiedField(null);
                                }
                            }}
                        >
                            <DialogTrigger asChild>
                                <button type="button" className="text-[11px] font-bold text-primary hover:underline">
                                    + {t('settings.agentCreateToken')}
                                </button>
                            </DialogTrigger>
                            <DialogContent className="w-[calc(100vw-1.5rem)] max-w-md bg-background-dark border border-white/10 text-white rounded-3xl sm:rounded-[2rem] p-4 sm:p-6 outline-none z-[1000] shadow-2xl max-h-[88dvh] overflow-y-auto overflow-x-hidden scrollbar-none">
                                <DialogHeader className="mb-3 sm:mb-4 text-left pr-8">
                                    <DialogTitle className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                                        <AppIcon name="key" className="text-primary text-[20px] shrink-0" />
                                        <span className="truncate">{createdToken ? t('settings.agentTokenCreatedTitle') : t('settings.agentCreateToken')}</span>
                                    </DialogTitle>
                                </DialogHeader>

                                {createdToken ? (
                                    <div className="space-y-4 min-w-0 w-full">
                                        <p className="text-xs leading-relaxed text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-xl p-3">
                                            {t('settings.agentTokenCopyWarning')}
                                        </p>

                                        <div className="space-y-2 min-w-0">
                                            <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Bearer Token</Label>
                                            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 bg-black/40 border border-white/10 rounded-xl p-3 min-w-0">
                                                <code className="text-[11px] sm:text-xs font-mono text-emerald-400 break-all min-w-0 flex-1 select-all">{createdToken.token}</code>
                                                <Button size="sm" className="w-full sm:w-auto shrink-0" onClick={() => copyValue(createdToken.token, 'token')}>
                                                    {copiedField === 'token' ? t('settings.agentCopied') : t('settings.agentCopyToken')}
                                                </Button>
                                            </div>
                                        </div>

                                        <div className="space-y-2 min-w-0">
                                            <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400">{t('settings.agentPromptTitle')}</Label>
                                            <p className="text-[11px] leading-relaxed text-slate-400">{t('settings.agentPromptHint')}</p>
                                            <div className="bg-black/40 border border-white/10 rounded-xl p-3 min-w-0 max-h-48 overflow-y-auto">
                                                <pre className="text-[11px] leading-relaxed font-mono text-slate-200 whitespace-pre-wrap break-words select-all">{agentPrompt}</pre>
                                            </div>
                                            <Button className="w-full" onClick={() => copyValue(agentPrompt, 'prompt')}>
                                                <AppIcon name="content_copy" className="text-[16px]" />
                                                {copiedField === 'prompt' ? t('settings.agentCopied') : t('settings.agentCopyPrompt')}
                                            </Button>
                                        </div>

                                        <details className="rounded-xl border border-white/10 bg-black/25 px-3 py-2.5 min-w-0">
                                            <summary className="cursor-pointer text-[11px] font-bold uppercase tracking-wider text-slate-400 hover:text-white select-none list-none flex items-center justify-between gap-2">
                                                <span>{t('settings.agentMcpConfigTitle')}</span>
                                                <AppIcon name="expand_more" className="text-[16px] shrink-0" />
                                            </summary>
                                            <div className="mt-2.5 space-y-2 min-w-0">
                                                <pre className="text-[11px] font-mono text-slate-300 bg-black/40 border border-white/10 rounded-xl p-3 overflow-x-auto max-w-full">{mcpHttpSnippet}</pre>
                                                <Button variant="secondary" className="w-full" onClick={() => copyValue(mcpHttpSnippet, 'mcp')}>
                                                    <AppIcon name="terminal" className="text-[16px]" />
                                                    {copiedField === 'mcp' ? t('settings.agentCopied') : t('settings.agentCopyMcp')}
                                                </Button>
                                            </div>
                                        </details>
                                    </div>
                                ) : (
                                    <div className="space-y-4">
                                        <div className="space-y-2">
                                            <Label htmlFor="token-name" className="text-[10px] font-black uppercase tracking-widest text-slate-400">{t('settings.agentTokenName')}</Label>
                                            <Input
                                                id="token-name"
                                                value={tokenName}
                                                onChange={(e) => setTokenName(e.target.value)}
                                                placeholder={t('settings.agentTokenNamePlaceholder')}
                                            />
                                        </div>

                                        <div className="space-y-2">
                                            <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400">{t('settings.agentScopeLabel')}</Label>
                                            <select
                                                className="w-full h-11 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-base text-white outline-none"
                                                value={tokenScope}
                                                onChange={(e) => setTokenScope(e.target.value as 'services:write' | 'services:read')}
                                            >
                                                <option value="services:write" className="bg-surface-dark">{t('settings.agentScopeWrite')}</option>
                                                <option value="services:read" className="bg-surface-dark">{t('settings.agentScopeRead')}</option>
                                            </select>
                                        </div>

                                        <div className="space-y-2">
                                            <Label className="text-[10px] font-black uppercase tracking-widest text-slate-400">{t('settings.agentExpiry')}</Label>
                                            <select
                                                className="w-full h-11 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-base text-white outline-none"
                                                value={tokenExpiryDays === null ? 'never' : String(tokenExpiryDays)}
                                                onChange={(e) => setTokenExpiryDays(e.target.value === 'never' ? null : Number(e.target.value))}
                                            >
                                                <option value="never" className="bg-surface-dark">{t('settings.agentExpiryNever')}</option>
                                                <option value="90" className="bg-surface-dark">{t('settings.agentExpiry90')}</option>
                                                <option value="365" className="bg-surface-dark">{t('settings.agentExpiry365')}</option>
                                            </select>
                                        </div>

                                        {tokensError && <p role="alert" className="text-xs text-red-400">{tokensError}</p>}

                                        <Button className="w-full h-12 rounded-xl" onClick={handleCreateToken} disabled={creatingToken || !tokenName.trim()}>
                                            {creatingToken && <AppIcon name="progress_activity" className="animate-spin mr-2" />}
                                            {t('settings.agentCreateBtn')}
                                        </Button>
                                    </div>
                                )}
                            </DialogContent>
                        </Dialog>
                    </div>
                    <div className="apple-card overflow-hidden rounded-[1.25rem] p-4 space-y-3">
                        <p className="text-[12px] leading-relaxed text-slate-400">{t('settings.agentDescription')}</p>
                        {tokensLoading ? (
                            <p className="text-xs text-slate-500">...</p>
                        ) : tokens.length === 0 ? (
                            <p className="text-xs text-slate-500">{t('settings.agentNoTokens')}</p>
                        ) : (
                            <div className="divide-y divide-white/5 border-t border-white/5 pt-2">
                                {tokens.map((tok) => (
                                    <div key={tok.id} className="py-2.5 flex items-center justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="text-xs font-bold text-white truncate">{tok.name}</p>
                                            <p className="text-[10px] font-mono text-slate-400">
                                                {tok.token_prefix}… · {tok.scope}
                                            </p>
                                            <p className="text-[10px] text-slate-500">
                                                {t('settings.agentLastUsed')}: {tok.last_used_at ? new Date(tok.last_used_at).toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-US') : t('settings.agentNeverUsed')}
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => handleRevokeToken(tok.id)}
                                            className="shrink-0 rounded-lg px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-red-400 hover:bg-red-500/10 transition-colors"
                                        >
                                            {t('settings.agentRevoke')}
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {process.env.NEXT_PUBLIC_DONATE_URL?.trim() && (
                    <div className="mb-5">
                        <h3 className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{t('settings.supportDevelopment')}</h3>
                        <div className="apple-card overflow-hidden rounded-[1.25rem]">
                            <div className="p-4 bg-gradient-to-br from-primary/8 to-transparent">
                                <div className="flex gap-3 mb-3.5">
                                    <div className="shrink-0 mt-0.5"><AppIcon name="favorite" className="text-primary text-[20px]" /></div>
                                    <p className="text-[13px] leading-relaxed text-slate-300">{t('settings.supportDevelopmentDescription')}</p>
                                </div>
                                <Button className="flex w-full h-11 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-white shadow-lg shadow-primary/20 active:scale-[0.98] transition-all" asChild>
                                    <a href={process.env.NEXT_PUBLIC_DONATE_URL.trim()} target="_blank" rel="noopener noreferrer">
                                        <AppIcon name="coffee" className="text-[18px]" />
                                        {t('settings.donate')}
                                    </a>
                                </Button>
                            </div>
                        </div>
                    </div>
                )}

                <div className="mb-5">
                    <h3 className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{t('settings.supportContact')}</h3>
                    <div className="apple-card overflow-hidden rounded-[1.25rem] divide-y divide-white/8">
                        <Dialog>
                            <DialogTrigger asChild>
                                <button type="button" className="w-full flex items-center justify-between px-4 py-3 text-left active:bg-white/5 transition-colors cursor-pointer group focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
                                    <div className="flex items-center gap-3">
                                        <div className="flex size-8 items-center justify-center rounded-xl bg-purple-500/12 text-purple-400"><AppIcon name="help" className="text-[20px]" /></div>
                                        <span className="text-[14px] font-medium text-white">{t('settings.faq')}</span>
                                    </div>
                                    <AppIcon name="chevron_right" className="text-[18px] text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                                </button>
                            </DialogTrigger>
                            <DialogContent className="w-[calc(100vw-1.5rem)] max-w-md bg-background-dark border border-white/10 text-white rounded-[1.75rem] p-5 sm:p-6 outline-none z-[1000] shadow-2xl">
                                <DialogHeader className="mb-4 text-left pr-8"><DialogTitle className="text-lg sm:text-xl font-bold text-white">{t('settings.faq')}</DialogTitle></DialogHeader>
                                <div className="flex flex-col max-h-[70dvh] overflow-y-auto pr-0.5 custom-scrollbar scrollbar-none">
                                    {faqItems.map((item: FAQItemData, idx: number) => (
                                        <FAQItem key={idx} item={item} isOpen={activeFaq === idx} onClick={() => setActiveFaq(activeFaq === idx ? null : idx)} />
                                    ))}
                                </div>
                            </DialogContent>
                        </Dialog>
                        {process.env.NEXT_PUBLIC_SUPPORT_URL?.trim() && (
                            <a
                                href={process.env.NEXT_PUBLIC_SUPPORT_URL.trim()}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center justify-between px-4 py-3 active:bg-white/5 transition-colors cursor-pointer group outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="flex size-8 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-400"><AppIcon name="support_agent" className="text-[20px]" /></div>
                                    <span className="text-[14px] font-medium text-white">{t('settings.contactSupport')}</span>
                                </div>
                                <AppIcon name="chevron_right" className="text-[18px] text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                            </a>
                        )}
                    </div>
                </div>

                <div className="mb-4">
                    <h3 className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{t('settings.legal')}</h3>
                    <div className="apple-card overflow-hidden rounded-[1.25rem]">
                        <div className="flex flex-col">
                            <div className="flex items-center gap-3 px-4 py-3 border-b border-white/8">
                                <AppIcon name="gavel" className="text-[20px] text-slate-400 shrink-0" />
                                <p className="text-[13px] leading-relaxed text-slate-400">
                                    {t('settings.legalDescription')}
                                </p>
                            </div>
                            {([
                                { key: 'terms' as const, label: t('settings.terms'), icon: "description" },
                                { key: 'privacy' as const, label: t('settings.privacy'), icon: "security" },
                            ]).map((link) => (
                                <button
                                    key={link.key}
                                    type="button"
                                    onClick={() => setActiveLegalDoc(link.key)}
                                    className="w-full flex items-center justify-between px-4 py-3 text-left active:bg-white/5 transition-colors border-b border-white/8 last:border-0 group outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                                >
                                    <div className="flex items-center gap-3">
                                        <AppIcon name={link.icon} className="text-[20px] text-slate-400 group-hover:text-primary transition-colors" />
                                        <span className="text-[14px] font-medium text-slate-200 group-hover:text-white transition-colors">{link.label}</span>
                                    </div>
                                    <AppIcon name="chevron_right" className="text-[18px] text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            </main>

            <Dialog open={Boolean(activeLegalDoc)} onOpenChange={(open) => { if (!open) setActiveLegalDoc(null); }}>
                <DialogContent className="w-[calc(100vw-1.5rem)] max-w-md bg-background-dark border border-white/10 text-white rounded-[1.75rem] p-5 sm:p-6 outline-none z-[1000] shadow-2xl">
                    {currentLegalDoc && (
                        <>
                            <DialogHeader className="mb-3 text-left pr-8">
                                <DialogTitle className="text-lg font-bold text-white leading-snug">
                                    {currentLegalDoc.title}
                                </DialogTitle>
                                <p className="text-[11px] font-medium text-slate-400 mt-1">
                                    {currentLegalDoc.updatedAt}
                                </p>
                            </DialogHeader>
                            <div className="max-h-[68dvh] overflow-y-auto pr-1 space-y-4 custom-scrollbar scrollbar-none">
                                <p className="text-[13px] leading-relaxed text-slate-300 bg-white/[0.035] border border-white/8 rounded-2xl p-3.5">
                                    {currentLegalDoc.intro}
                                </p>
                                {currentLegalDoc.sections.map((section) => (
                                    <section key={section.heading} className="space-y-1.5">
                                        <h4 className="text-[13px] font-bold text-white">
                                            {section.heading}
                                        </h4>
                                        {section.body.map((paragraph, idx) => (
                                            <p key={idx} className="text-[12.5px] leading-relaxed text-slate-300">
                                                {paragraph}
                                            </p>
                                        ))}
                                    </section>
                                ))}
                            </div>
                        </>
                    )}
                </DialogContent>
            </Dialog>

            <footer className="flex flex-col items-center gap-2 text-center mt-2 pt-4 pb-2 border-t border-white/8">
                <div className="flex items-center gap-2.5 font-mono text-[11px]">
                    <a href="https://github.com/vldks/paydayit" target="_blank" rel="noopener noreferrer" className="px-3 py-1.5 rounded-xl bg-white/[0.04] border border-white/8 text-slate-300 hover:text-white active:bg-white/10 transition-colors">GitHub</a>
                </div>
                <p className="text-[10px] font-mono text-slate-500 tracking-wider">{t('settings.footer')}</p>
            </footer>
        </div>
    );
}
