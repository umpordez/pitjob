import { useMutation, useQuery } from '@tanstack/react-query';
import fetchApi from '@/lib/fetch-api';
import { invalidate } from '@/lib/query-client';
import type { Hunt, HuntInput } from '@shared/hunts';

const KEY = ['hunts'];
interface HuntList {
    rows: Hunt[];
    running: boolean;
    /** The jobhunter, the app that searches, answers. */
    up: boolean;
}

const refresh = () => invalidate(KEY);

export function useHunts() {
    return useQuery({
        queryKey: [...KEY, 'list'],
        queryFn: () => fetchApi<HuntList>('hunts'),
        // The app also hunts on its own: this is how the pages notice.
        refetchInterval: ({ state: { data } }) =>
            data && (data.running || !data.up) ? 4000 : 60_000
    });
}

/** Asks again every 2 seconds while the hunt runs. */
export function useHunt(id: string | undefined) {
    return useQuery({
        queryKey: [...KEY, 'one', id],
        enabled: !!id,
        staleTime: 0,
        queryFn: async () => (await fetchApi<{ hunt: Hunt }>(`hunts/${id}`)).hunt,
        refetchInterval: query =>
            query.state.data?.status === 'running' ? 2000 : false
    });
}

export function useStartHunt() {
    return useMutation({
        mutationFn: (input: HuntInput) =>
            fetchApi<{ hunt: Hunt }>('hunts', input, 'POST'),
        onSuccess: refresh
    });
}

export function useStopHunt() {
    return useMutation({
        mutationFn: (id: string) =>
            fetchApi<{ hunt: Hunt }>(`hunts/${id}/stop`, {}, 'POST'),
        onSuccess: refresh
    });
}
