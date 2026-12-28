import { useMutation } from '@tanstack/react-query';
import fetchApi from '@/lib/fetch-api';
import { invalidate } from '@/lib/query-client';
import type { ReplyFound, ReplyInput, ReplySaved } from '@shared/replies';

export function useReadReply() {
    return useMutation({
        mutationFn: (text: string) =>
            fetchApi<ReplyFound>('replies/read', { text }, 'POST')
    });
}

export function useSaveReply() {
    return useMutation({
        mutationFn: (reply: ReplyInput) =>
            fetchApi<ReplySaved>('replies', reply, 'POST'),
        onSuccess: () => invalidate(['jobs'], ['history'])
    });
}
