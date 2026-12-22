import { useQuery } from '@tanstack/react-query';
import fetchApi from '@/lib/fetch-api';
import type { Setup } from '@shared/setup';

export const SETUP_KEY = ['setup'];

export function useSetup() {
    return useQuery({
        queryKey: SETUP_KEY,
        queryFn: async () => (await fetchApi<{ setup: Setup }>('setup')).setup
    });
}
