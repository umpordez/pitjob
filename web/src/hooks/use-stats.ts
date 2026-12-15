import { useQuery } from '@tanstack/react-query';
import fetchApi from '@/lib/fetch-api';
import type { Stats } from '@shared/stats';

/** Under "jobs", so any change to a job asks for it again. */
export function useStats() {
    return useQuery({
        queryKey: ['jobs', 'stats'],
        queryFn: async () => (await fetchApi<{ stats: Stats }>('stats')).stats
    });
}
