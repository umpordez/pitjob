import { useMutation, useQuery } from '@tanstack/react-query';
import fetchApi from '@/lib/fetch-api';
import { invalidate } from '@/lib/query-client';
import type { Chat, ChatMessage } from '@shared/chat';

export const CHATS_KEY = ['chats'];

export function useChats() {
    return useQuery({
        queryKey: [...CHATS_KEY, 'list'],
        // One whose first message was refused has nothing to show.
        queryFn: async () => (await fetchApi<{ rows: Chat[] }>('chats'))
            .rows.filter(chat => chat.title)
    });
}

export function useMessages(chatId: string | null) {
    return useQuery({
        queryKey: [...CHATS_KEY, 'one', chatId],
        enabled: !!chatId,
        queryFn: async () => (await fetchApi<{ messages: ChatMessage[] }>(
            `chats/${chatId}`
        )).messages
    });
}

export function useDeleteChat() {
    return useMutation({
        mutationFn: (id: string) => fetchApi(`chats/${id}`, undefined, 'DELETE'),
        onSuccess: () => invalidate([...CHATS_KEY, 'list'])
    });
}
