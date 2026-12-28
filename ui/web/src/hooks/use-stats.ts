import { useQuery } from '@tanstack/react-query';
import fetchApi from '@/lib/fetch-api';
import type { Stats } from '@shared/stats';

export function useStats() {
    return useQuery({
        queryKey: ['jobs', 'stats'],
        queryFn: async () => (await fetchApi<{ stats: Stats }>('stats')).stats
    });
}
