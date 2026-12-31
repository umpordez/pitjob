import { useEffect, useRef } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { matchLocale, type Locale } from '@/i18n';
import fetchApi from '@/lib/fetch-api';
import { invalidate, queryClient } from '@/lib/query-client';
import type {
    Agency,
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
const SCOPE = { id: 'settings' };

const showErrorInPlace = (): void => undefined;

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

export function useChangeSettings() {
    return useMutation({
        scope: SCOPE,
        mutationFn: (changes: Partial<SettingsInput>) =>
            fetchApi('settings', changes, 'PATCH'),
        onMutate: async changes => {
            await queryClient.cancelQueries({ queryKey: KEY, exact: true });
            queryClient.setQueryData<Settings>(KEY, current =>
                current && { ...current, ...changes });
        },
        onSettled: () => {
            if (queryClient.isMutating({ predicate: ({ options }) =>
                options.scope?.id === SCOPE.id }) === 1) {
                void queryClient.invalidateQueries({ queryKey: KEY, exact: true });
            }
        }
    });
}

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

interface Connection {
    provider: Keyed;
    key: string;
    custom_url?: string;
    use: boolean;
    unchecked?: boolean;
}

export function useConnect() {
    return useMutation({
        mutationFn: async (connection: Connection) => (await fetchApi<{
            settings: Settings;
        }>('settings/connect', connection, 'POST')).settings,
        onSuccess: settings => {
            queryClient.setQueryData(KEY, settings);
            invalidate([...KEY, 'models']);
        },
        onError: showErrorInPlace
    });
}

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

export function useAgencies() {
    return useQuery({
        queryKey: [...KEY, 'agencies'],
        queryFn: async () =>
            (await fetchApi<{ agencies: Agency[] }>('settings/agencies')).agencies
    });
}

export function useKeepAgencies() {
    return useMutation({
        scope: SCOPE,
        mutationFn: (kept_agencies: string[]) =>
            fetchApi('settings', { kept_agencies }, 'PATCH'),
        onSettled: () => invalidate(KEY, ['jobs'])
    });
}

export function useFindBoards() {
    return useMutation({
        mutationFn: async (text: string) =>
            (await fetchApi<{ boards: BoardFound[] }>('settings/boards', { text })).boards,
        onError: showErrorInPlace
    });
}

export function useTestAi() {
    return useMutation({
        mutationFn: async () =>
            (await fetchApi<{ answer: string }>('settings/test', {}, 'POST')).answer,
        onError: showErrorInPlace
    });
}

export function useModels(provider: Provider) {
    return useQuery({
        queryKey: [...KEY, 'models', provider],
        queryFn: () => fetchApi<ModelList>('settings/models', { provider }),
        enabled: provider !== 'none',
        retry: false,
        staleTime: 5 * 60 * 1000
    });
}
