import { keepPreviousData, useQuery } from '@tanstack/react-query';
import fetchApi from '@/lib/fetch-api';
import { invalidate } from '@/lib/query-client';
import type { CLICKS, HistoryGroup, HistoryPage } from '@shared/history';

const KEY = ['history'];
// The app opens the posting too, to see if it is still up: by then it
// knows, and the job says so.
const CHECKED_AFTER = 10_000;

export function useHistory(group: HistoryGroup | undefined, limit: number) {
    return useQuery({
        queryKey: [...KEY, group, limit],
        placeholderData: keepPreviousData,
        // Every other page adds to it.
        staleTime: 0,
        queryFn: () => fetchApi<HistoryPage>('history', { group, limit })
    });
}

/** Keeps that a link out of the app was opened. */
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

/**
 * For a link that leads out of the app: keeps that it was opened, with
 * the left button or the middle one. The link works the same without it.
 */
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
