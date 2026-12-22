import { QueryClient, type QueryKey } from '@tanstack/react-query';
import { toast } from 'sonner';

export function showError(error: unknown): void {
    toast.error((error as Error).message);
}

export const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            staleTime: 1000 * 60 * 5,
            gcTime: 1000 * 60 * 30,
            refetchOnWindowFocus: false,
            retry: 1
        },
        mutations: { onError: showError }
    }
});

export function invalidate(...keys: QueryKey[]): void {
    for (const queryKey of keys) {
        void queryClient.invalidateQueries({ queryKey });
    }
}
