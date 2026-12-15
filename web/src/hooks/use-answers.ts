import { useMutation, useQuery } from '@tanstack/react-query';
import fetchApi from '@/lib/fetch-api';
import { invalidate } from '@/lib/query-client';
import type { Answer, AnswerInput } from '@shared/answers';

const KEY = ['answers'];
const refresh = () => invalidate(KEY);

export function useAnswers() {
    return useQuery({
        queryKey: KEY,
        queryFn: async () => (await fetchApi<{ rows: Answer[] }>('answers')).rows
    });
}

/** Creates without an id, changes with one. */
export function useSaveAnswer() {
    return useMutation({
        mutationFn: ({ id, ...data }: AnswerInput & { id?: string }) => id
            ? fetchApi<{ answer: Answer }>(`answers/${id}`, data, 'PATCH')
            : fetchApi<{ answer: Answer }>('answers', data, 'POST'),
        onSuccess: refresh
    });
}

export function useDeleteAnswer() {
    return useMutation({
        mutationFn: (id: string) => fetchApi(`answers/${id}`, undefined, 'DELETE'),
        onSuccess: refresh
    });
}
