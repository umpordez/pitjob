import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import fetchApi from '@/lib/fetch-api';
import { invalidate } from '@/lib/query-client';
import type { AuditEntry, AuditKind, AuditPage } from '@shared/audit';

const KEY = ['audit'];
const REFRESH = 3000;

export function useAudit(
    filters: { kind?: AuditKind; search?: string; limit: number },
    enabled: boolean
) {
    return useQuery({
        queryKey: [...KEY, 'list', filters],
        queryFn: () => fetchApi<AuditPage>('audit', filters),
        placeholderData: keepPreviousData,
        refetchInterval: REFRESH,
        staleTime: 0,
        enabled
    });
}

export function useAuditEntry(id: string) {
    return useQuery({
        queryKey: [...KEY, 'one', id],
        queryFn: async () =>
            (await fetchApi<{ entry: AuditEntry }>(`audit/${id}`)).entry
    });
}

export function useClearAudit() {
    return useMutation({
        mutationFn: () => fetchApi('audit', {}, 'DELETE'),
        onSuccess: () => invalidate(KEY)
    });
}
