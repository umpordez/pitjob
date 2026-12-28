import { useQuery } from '@tanstack/react-query';
import fetchApi from '@/lib/fetch-api';
import type { McpInfo } from '@shared/mcp';

export function useMcp() {
    return useQuery({
        queryKey: ['mcp'],
        refetchInterval: 10_000,
        queryFn: async () => (await fetchApi<{ mcp: McpInfo }>('mcp')).mcp
    });
}
