import { useMutation, useQuery } from '@tanstack/react-query';
import fetchApi from '@/lib/fetch-api';
import { invalidate } from '@/lib/query-client';
import type { Provider, Settings, SettingsChanges } from '@shared/settings';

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
        queryFn: async () => (await fetchApi<{ models: string[] }>(
            'settings/models', { provider }
        )).models,
        enabled: enabled && provider !== 'none',
        retry: false,
        staleTime: 5 * 60 * 1000
    });
}
