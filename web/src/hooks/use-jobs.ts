import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import fetchApi from '@/lib/fetch-api';
import { invalidate } from '@/lib/query-client';
import { employerOf, type About, type Interview } from '@shared/company';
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

export function useCloseJob() {
    return useMutation({
        mutationFn: ({ id, closed }: { id: string; closed: boolean }) =>
            fetchApi<{ job: Job }>(`jobs/${id}/closed`, { closed }, 'POST'),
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
