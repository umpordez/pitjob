import { keepPreviousData, useIsMutating, useMutation, useQuery } from '@tanstack/react-query';
import fetchApi from '@/lib/fetch-api';
import { invalidate } from '@/lib/query-client';
import { employerOf, type About, type Interview } from '@shared/company';
import type { HistoryEntry } from '@shared/history';
import { periodOf, type Hunt } from '@shared/hunts';
import type {
    Applied,
    Draft,
    DraftInput,
    Job,
    JobFilters,
    JobInput,
    JobPage,
    Status
} from '@shared/jobs';
import type { Practice, PracticeSet, PracticeSetInput } from '@shared/practice';

interface Saved {
    job: Job;
    versions?: string[];
}

const KEY = ['jobs'];
const refresh = () => invalidate(KEY);

export function useJobs(filters: JobFilters, live = false) {
    return useQuery({
        queryKey: [...KEY, 'list', filters],
        placeholderData: keepPreviousData,
        refetchInterval: live ? 4000 : false,
        queryFn: () => fetchApi<JobPage>('jobs', filters)
    });
}

export function useTags() {
    return useQuery({
        queryKey: [...KEY, 'tags'],
        queryFn: async () => (await fetchApi<JobPage>('jobs', { limit: 1 }))
            .tags.map(({ value }) => value)
    });
}

async function readAll(filters: Partial<JobFilters>): Promise<Job[]> {
    const rows: Job[] = [];
    for (let page = 1, pages = 1; page <= pages; page++) {
        const got = await fetchApi<JobPage>('jobs', {
            ...filters, facets: false, sort: 'score', page, limit: 100
        });
        rows.push(...got.rows);
        pages = got.totalPages;
    }
    return rows;
}

export function useAllJobs(statuses: Status[]) {
    return useQuery({
        queryKey: [...KEY, 'all', statuses],
        queryFn: async () => (await Promise.all(
            statuses.map(status => readAll({ status }))
        )).flat()
    });
}

export function useJobsOfHunt(hunt: Hunt) {
    return useQuery({
        queryKey: [...KEY, 'hunt', hunt.id, hunt.utc_finished_on],
        placeholderData: keepPreviousData,
        refetchInterval: hunt.status === 'running' ? 4000 : false,
        queryFn: () => readAll(periodOf(hunt))
    });
}

export function useJob(id: string | null) {
    return useQuery({
        queryKey: [...KEY, 'one', id],
        enabled: !!id,
        queryFn: () =>
            fetchApi<{
                job: Job; applied: Applied[]; original: Applied | null;
                same: Applied[]; about: About | null;
                history: HistoryEntry[];
            }>(`jobs/${id}`)
    });
}

export function useInterview(job: Job) {
    const { name, site } = employerOf(job);
    return useQuery({
        queryKey: ['interview', job.id, name, site],
        queryFn: () =>
            fetchApi<{ interview: Interview | null }>(`jobs/${job.id}/interview`)
    });
}

export function useSaveJob() {
    return useMutation({
        mutationFn: ({ id, ...data }: Partial<JobInput> & { id?: string }) =>
            id
                ? fetchApi<Saved>(`jobs/${id}`, data, 'PATCH')
                : fetchApi<Saved>('jobs', data, 'POST'),
        onSuccess: refresh
    });
}

export function useAddJobFromUrl() {
    return useMutation({
        mutationFn: (url: string) =>
            fetchApi<{ job: Job }>('jobs/from-url', { url }, 'POST'),
        onSuccess: refresh
    });
}

export function useDeleteJob() {
    return useMutation({
        mutationFn: (id: string) => fetchApi(`jobs/${id}`, undefined, 'DELETE'),
        onSuccess: refresh
    });
}

export function useDuplicateJob() {
    return useMutation({
        mutationFn: ({ id, of }: { id: string; of: string }) =>
            fetchApi<{ job: Job }>(`jobs/${id}/duplicate`, { of }, 'POST'),
        onSuccess: refresh
    });
}

export function useCloseJob() {
    return useMutation({
        mutationFn: ({ id, closed }: { id: string; closed: boolean }) =>
            fetchApi<{ job: Job }>(`jobs/${id}/closed`, { closed }, 'POST'),
        onSuccess: refresh
    });
}

const scoreKey = (id: string) => ['score', id];

export function useScoreJob(id: string) {
    return useMutation({
        mutationKey: scoreKey(id),
        mutationFn: () =>
            fetchApi<{ job: Job }>(`jobs/${id}/score`, {}, 'POST'),
        onSuccess: refresh
    });
}

export function useIsScoring(id: string): boolean {
    return useIsMutating({ mutationKey: scoreKey(id) }) > 0;
}

export function useTldr() {
    return useMutation({
        mutationFn: (id: string) =>
            fetchApi<{ job: Job }>(`jobs/${id}/tldr`, {}, 'POST'),
        onSuccess: refresh
    });
}

export function useAbout() {
    return useMutation({
        mutationFn: (id: string) =>
            fetchApi<{ about: About }>(`jobs/${id}/about`, {}, 'POST'),
        onSuccess: refresh
    });
}

export function useDraft() {
    return useMutation({
        mutationFn: ({ id, ...input }: DraftInput & { id: string }) =>
            fetchApi<Draft>(`jobs/${id}/draft`, input, 'POST'),
        onSuccess: refresh
    });
}

export function usePractice() {
    return useMutation({
        mutationFn: ({ id, refresh }: { id: string; refresh: boolean }) =>
            fetchApi<{ practice: Practice }>(`jobs/${id}/practice`, { refresh }, 'POST'),
        onSuccess: refresh
    });
}

export function usePracticeSet() {
    return useMutation({
        mutationFn: (input: PracticeSetInput) =>
            fetchApi<{ set: PracticeSet }>('practice/set', input, 'POST')
    });
}

export function usePracticeRequest() {
    return useMutation({
        mutationFn: (input: PracticeSetInput) =>
            fetchApi<{ text: string }>('practice/request', input, 'POST')
    });
}

export function usePracticed() {
    return useMutation({
        mutationFn: ({ id, ...input }: { id: string; export: string }) =>
            fetchApi<{ practice: Practice }>(`jobs/${id}/practice/report`, input, 'POST'),
        onSuccess: refresh
    });
}

export function useSweep() {
    return useMutation({
        mutationFn: (maxScore: number) =>
            fetchApi<{ archived: number }>('jobs/sweep', { maxScore }, 'POST'),
        onSuccess: refresh
    });
}
