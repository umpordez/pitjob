import { keepPreviousData, useQuery } from '@tanstack/react-query';
import fetchApi from '@/lib/fetch-api';
import { invalidate } from '@/lib/query-client';
import type { CLICKS, HistoryGroup, HistoryRow } from '@shared/history';
import type { Page } from '@shared/page';

const KEY = ['history'];
const CHECKED_AFTER = 10_000;

export function useHistory(group: HistoryGroup | undefined, page: number) {
    return useQuery({
        queryKey: [...KEY, group, page],
        placeholderData: keepPreviousData,
        staleTime: 0,
        queryFn: () => fetchApi<Page<HistoryRow>>('history', { group, page })
    });
}

export function recordClick(
    job_id: string, kind: typeof CLICKS[number], url: string
): void {
    fetchApi('history', { job_id, kind, url }, 'POST').then(() => {
        invalidate(KEY, ['jobs', 'one', job_id]);
        if (kind === 'opened') {
            setTimeout(() => invalidate(['jobs']), CHECKED_AFTER);
        }
    }, err => console.error('[history] a click was not kept', err));
}

export function clicked(job_id: string, kind: typeof CLICKS[number], url: string) {
    return {
        onClick: () => recordClick(job_id, kind, url),
        onAuxClick: (e: { button: number }) => {
            if (e.button === 1) {
                recordClick(job_id, kind, url);
            }
        }
    };
}
