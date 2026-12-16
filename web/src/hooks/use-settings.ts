import { useEffect, useRef } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { matchLocale, type Locale } from '@/i18n';
import fetchApi from '@/lib/fetch-api';
import { invalidate, queryClient } from '@/lib/query-client';
import type {
    BoardFound,
    Keyed,
    ModelList,
    Provider,
    Settings,
    SettingsChanges,
    SettingsInput,
    SourceStats
} from '@shared/settings';

const KEY = ['settings'];

export function useSettings() {
    return useQuery({
        queryKey: KEY,
        queryFn: async () =>
            (await fetchApi<{ settings: Settings }>('settings')).settings
    });
}

export function useSaveSettings() {
    return useMutation({
        mutationFn: (changes: SettingsChanges) =>
            fetchApi<{ settings: Settings }>('settings', changes, 'PATCH'),
        onSuccess: () => invalidate(KEY)
    });
}

/**
 * For controls that save as they change: the page shows the change at
 * once, and the requests go one after the other, in the order made.
 */
export function useChangeSettings() {
    return useMutation({
        scope: { id: 'settings' },
        mutationFn: (changes: Partial<SettingsInput>) =>
            fetchApi('settings', changes, 'PATCH'),
        onMutate: async changes => {
            // A read still on its way would bring back the old values.
            await queryClient.cancelQueries({ queryKey: KEY, exact: true });
            queryClient.setQueryData<Settings>(KEY, current =>
                current && { ...current, ...changes });
        },
        onSettled: () => {
            // Only the last one reads back, or a switch would flicker.
            if (queryClient.isMutating({ predicate: ({ options }) =>
                options.scope?.id === 'settings' }) === 1) {
                void queryClient.invalidateQueries({ queryKey: KEY, exact: true });
            }
        }
    });
}

/**
 * Tells the server the language of the app, so that a search that runs
 * on its own writes in it too. A failure is not tried again until the
 * next change.
 */
export function useSyncLocale() {
    const { i18n } = useTranslation();
    const { data: settings } = useSettings();
    const { mutate } = useChangeSettings();
    const told = useRef<Locale>(undefined);
    const saved = settings?.locale;
    const locale = matchLocale(i18n.language);
    useEffect(() => {
        if (saved && saved !== locale && told.current !== locale) {
            mutate({ locale });
        }
        if (saved) {
            told.current = locale;
        }
    }, [saved, locale, mutate]);
}

export interface Connection {
    provider: Keyed;
    key: string;
    custom_url?: string;
    use: boolean;
    unchecked?: boolean;
}

/** Saves a key after the provider takes it. The form shows the error. */
export function useConnect() {
    return useMutation({
        mutationFn: async (connection: Connection) => (await fetchApi<{
            settings: Settings;
        }>('settings/connect', connection, 'POST')).settings,
        onSuccess: settings => {
            queryClient.setQueryData(KEY, settings);
            invalidate([...KEY, 'models']);
        },
        onError: () => undefined
    });
}

/** What each site and company brought, by its id. */
export function useSourceStats() {
    return useQuery({
        queryKey: [...KEY, 'sources'],
        queryFn: async () => new Map(
            (await fetchApi<{ sources: SourceStats[] }>('settings/sources'))
                .sources.map(source => [source.id, source])
        ),
        staleTime: 30 * 1000
    });
}

/** Looks for the job board of a company, by name or link. */
export function useFindBoards() {
    return useMutation({
        mutationFn: async (text: string) =>
            (await fetchApi<{ boards: BoardFound[] }>('settings/boards', { text })).boards,
        onError: () => undefined
    });
}

/** Asks the saved AI for one short answer. */
export function useTestAi() {
    return useMutation({
        mutationFn: async () =>
            (await fetchApi<{ answer: string }>('settings/test', {}, 'POST')).answer,
        // The page shows the error next to the button.
        onError: () => undefined
    });
}

/** The models the saved key of a provider can use. Quiet when it fails. */
export function useModels(provider: Provider, enabled: boolean) {
    return useQuery({
        queryKey: [...KEY, 'models', provider],
        queryFn: () => fetchApi<ModelList>('settings/models', { provider }),
        enabled: enabled && provider !== 'none',
        retry: false,
        staleTime: 5 * 60 * 1000
    });
}
