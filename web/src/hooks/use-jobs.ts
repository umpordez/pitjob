import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import fetchApi from '@/lib/fetch-api';
import { invalidate } from '@/lib/query-client';
import type { About } from '@shared/company';
import type { HistoryEntry } from '@shared/history';
import type {
    Applied,
    Draft,
    DraftInput,
    Job,
    JobFilters,
    JobInput,
    JobPage
} from '@shared/jobs';
import type { Practice } from '@shared/practice';

const KEY = ['jobs'];
const refresh = () => invalidate(KEY);

/** `live` asks again every few seconds: a hunt is adding jobs. */
export function useJobs(filters: JobFilters, live = false) {
    return useQuery({
        queryKey: [...KEY, 'list', filters],
        placeholderData: keepPreviousData,
        refetchInterval: live ? 4000 : false,
        queryFn: () => fetchApi<JobPage>('jobs', filters)
    });
}

/** The whole job: the list comes without the description. */
export function useJob(id: string | null) {
    return useQuery({
        queryKey: [...KEY, 'one', id],
        enabled: !!id,
        queryFn: () =>
            fetchApi<{
                job: Job; applied: Applied[]; about: About | null;
                history: HistoryEntry[];
            }>(`jobs/${id}`)
    });
}

/** Creates without an id, changes with one. */
export function useSaveJob() {
    return useMutation({
        mutationFn: ({ id, ...data }: Partial<JobInput> & { id?: string }) =>
            id
                ? fetchApi<{ job: Job }>(`jobs/${id}`, data, 'PATCH')
                : fetchApi<{ job: Job }>('jobs', data, 'POST'),
        onSuccess: refresh
    });
}

/** The AI reads the page and fills the job. */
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

export function useScoreJob() {
    return useMutation({
        mutationFn: (id: string) =>
            fetchApi<{ job: Job }>(`jobs/${id}/score`, {}, 'POST'),
        onSuccess: refresh
    });
}

export function useTldr() {
    return useMutation({
        mutationFn: (id: string) =>
            fetchApi<{ job: Job }>(`jobs/${id}/tldr`, {}, 'POST'),
        onSuccess: refresh
    });
}

/** The AI looks the company up on the web: it takes a minute or two. */
export function useAbout() {
    return useMutation({
        mutationFn: (id: string) =>
            fetchApi<{ about: About }>(`jobs/${id}/about`, {}, 'POST'),
        onSuccess: refresh
    });
}

/** The AI writes one text, and all but the answers stay in the job. */
export function useDraft() {
    return useMutation({
        mutationFn: ({ id, ...input }: DraftInput & { id: string }) =>
            fetchApi<Draft>(`jobs/${id}/draft`, input, 'POST'),
        onSuccess: refresh
    });
}

/**
 * The interview of a job to practice in SayK: made by the AI once, and
 * again with `refresh`.
 */
export function usePractice() {
    return useMutation({
        mutationFn: ({ id, refresh }: { id: string; refresh: boolean }) =>
            fetchApi<{ practice: Practice }>(`jobs/${id}/practice`, { refresh }, 'POST'),
        onSuccess: refresh
    });
}

/** Reads an export of SayK: how the practice of this job went. */
export function usePracticed() {
    return useMutation({
        mutationFn: ({ id, ...input }: { id: string; export: string }) =>
            fetchApi<{ practice: Practice }>(`jobs/${id}/practice/report`, input, 'POST'),
        onSuccess: refresh
    });
}

/** Archives what is new and scored under `maxScore`. */
export function useSweep() {
    return useMutation({
        mutationFn: (maxScore: number) =>
            fetchApi<{ archived: number }>('jobs/sweep', { maxScore }, 'POST'),
        onSuccess: refresh
    });
}
