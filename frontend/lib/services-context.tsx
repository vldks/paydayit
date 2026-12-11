"use client";

import React, {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { fetchApi } from '@/lib/api';
import { Service, User } from '@/lib/types';

interface ServicesContextType {
    services: Service[];
    archivedServices: Service[];
    loading: boolean;
    refreshServices: (force?: boolean) => Promise<void>;
    removeServices: (ids: string[]) => void;
    archiveService: (id: string) => Promise<void>;
    unarchiveService: (id: string) => Promise<void>;
    bulkArchiveServices: (ids: string[]) => Promise<void>;
    ensureRates: () => Promise<void>;
    user: User | null;
    rates: Record<string, number>;
    updateSettings: (settings: { primary_currency?: string; language_code?: string }) => Promise<void>;
    error: string | null;
}

const ServicesContext = createContext<ServicesContextType | undefined>(undefined);

export function ServicesProvider({ children }: { children: React.ReactNode }) {
    const [allServices, setAllServices] = useState<Service[]>([]);
    const [user, setUser] = useState<User | null>(null);
    const [rates, setRates] = useState<Record<string, number>>({ USD: 1, RUB: 92 });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const successfulServicesLoad = useRef(false);
    const servicesRequest = useRef<Promise<void> | null>(null);
    const ratesRequest = useRef<Promise<void> | null>(null);
    const ratesLoaded = useRef(false);

    const loadServices = useCallback(() => {
        if (servicesRequest.current) {
            return servicesRequest.current;
        }

        if (!successfulServicesLoad.current) setLoading(true);
        setError(null);

        const request = fetchApi('/api/services?include_archived=true')
            .then((data: Service[]) => {
                successfulServicesLoad.current = true;
                setAllServices(data);
            })
            .catch((loadError: unknown) => {
                console.error('Failed to fetch services', loadError);
                setError(loadError instanceof Error ? loadError.message : 'Unable to load your data');
            })
            .finally(() => {
                setLoading(false);
                if (servicesRequest.current === request) servicesRequest.current = null;
            });

        servicesRequest.current = request;
        return request;
    }, []);

    const refreshServices = useCallback((force = false) => {
        const pending = servicesRequest.current;
        if (pending) return force ? pending.then(() => loadServices()) : pending;
        return loadServices();
    }, [loadServices]);

    const removeServices = useCallback((ids: string[]) => {
        const removed = new Set(ids);
        setAllServices((current) => current.filter((service) => !removed.has(service.id)));
    }, []);

    const archiveService = useCallback(async (id: string) => {
        await fetchApi(`/api/services/${id}/archive`, { method: 'POST' });
        const archivedAt = new Date().toISOString();
        setAllServices((current) =>
            current.map((service) => (service.id === id ? { ...service, archived_at: archivedAt } : service)),
        );
    }, []);

    const unarchiveService = useCallback(async (id: string) => {
        await fetchApi(`/api/services/${id}/unarchive`, { method: 'POST' });
        setAllServices((current) =>
            current.map((service) => (service.id === id ? { ...service, archived_at: null } : service)),
        );
    }, []);

    const bulkArchiveServices = useCallback(async (ids: string[]) => {
        await fetchApi('/api/services/bulk-archive', {
            method: 'POST',
            body: JSON.stringify({ ids }),
        });
        const idSet = new Set(ids);
        const archivedAt = new Date().toISOString();
        setAllServices((current) =>
            current.map((service) => (idSet.has(service.id) ? { ...service, archived_at: archivedAt } : service)),
        );
    }, []);

    const ensureRates = useCallback(() => {
        if (ratesLoaded.current) return Promise.resolve();
        if (ratesRequest.current) return ratesRequest.current;

        const request = fetchApi('/api/currencies')
            .then((data: Record<string, number>) => {
                setRates(data);
                ratesLoaded.current = true;
            })
            .catch((ratesError: unknown) => {
                console.warn('Failed to fetch currency rates', ratesError);
            })
            .finally(() => {
                if (ratesRequest.current === request) ratesRequest.current = null;
            });

        ratesRequest.current = request;
        return request;
    }, []);

    const updateSettings = useCallback(async (settings: { primary_currency?: string; language_code?: string }) => {
        const previousUser = user;
        setUser((current) => (current ? { ...current, ...settings } : current));

        try {
            await fetchApi('/api/me/settings', {
                method: 'PATCH',
                body: JSON.stringify(settings),
            });

            if (settings.primary_currency) void refreshServices(true);
            if (!previousUser) {
                const currentUser = (await fetchApi('/api/me')) as User;
                setUser({ ...currentUser, ...settings });
            }
        } catch (settingsError) {
            setUser(previousUser);
            console.error('Failed to update settings', settingsError);
        }
    }, [refreshServices, user]);

    useEffect(() => {
        const controller = new AbortController();
        void refreshServices();
        void fetchApi('/api/me', { signal: controller.signal })
            .then((data: User) => setUser(data))
            .catch((userError: unknown) => {
                if (!controller.signal.aborted) console.error('Failed to fetch user settings', userError);
            });

        return () => controller.abort();
    }, [refreshServices]);

    const services = useMemo(() => allServices.filter((s) => !s.archived_at), [allServices]);
    const archivedServices = useMemo(() => allServices.filter((s) => Boolean(s.archived_at)), [allServices]);

    const value = useMemo(
        () => ({
            services,
            archivedServices,
            loading,
            refreshServices,
            removeServices,
            archiveService,
            unarchiveService,
            bulkArchiveServices,
            ensureRates,
            user,
            rates,
            updateSettings,
            error,
        }),
        [
            services,
            archivedServices,
            loading,
            refreshServices,
            removeServices,
            archiveService,
            unarchiveService,
            bulkArchiveServices,
            ensureRates,
            user,
            rates,
            updateSettings,
            error,
        ],
    );

    return <ServicesContext.Provider value={value}>{children}</ServicesContext.Provider>;
}

export function useServices() {
    const context = useContext(ServicesContext);
    if (!context) {
        throw new Error('useServices must be used within a ServicesProvider');
    }
    return context;
}
