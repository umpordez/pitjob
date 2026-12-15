import { useMutation, useQuery } from '@tanstack/react-query';
import fetchApi from '@/lib/fetch-api';
import { invalidate } from '@/lib/query-client';
import { readPdfText } from '@/lib/read-file';
import type { Profile, ProfileGuess, ProfileInput } from '@shared/profile';
import type { ResumeReview, Rewrite } from '@shared/review';

const KEY = ['profile'];

export function useProfile() {
    return useQuery({
        queryKey: KEY,
        queryFn: async () =>
            (await fetchApi<{ profile: Profile }>('profile')).profile
    });
}

export function useSaveProfile() {
    return useMutation({
        mutationFn: (changes: Partial<ProfileInput>) =>
            fetchApi<{ profile: Profile }>('profile', changes, 'PATCH'),
        onSuccess: () => invalidate(KEY)
    });
}

/** The AI reads the resume and suggests the short fields. */
export function useGuessProfile() {
    return useMutation({
        mutationFn: async (resume: string) => (await fetchApi<{ guess: ProfileGuess }>(
            'profile/guess', { resume }, 'POST'
        )).guess
    });
}

/** The text of a site, or of the PDF at that address. */
export function useReadSite() {
    return useMutation({
        mutationFn: async (url: string) => {
            const { site } = await fetchApi<{ site: { text: string; pdf?: string } }>(
                'profile/from-url', { url }, 'POST'
            );
            return site.pdf ? readPdfText(site.pdf) : site.text;
        }
    });
}

/** Three AI readers, each with a report. Takes up to a minute and a half. */
export function useReviewResume() {
    return useMutation({
        mutationFn: async (resume: string) => (await fetchApi<{ review: ResumeReview }>(
            'profile/review', { resume }, 'POST'
        )).review
    });
}

export interface Rewritten {
    text: string;
    /** Numbers and names that were not in the original. */
    added: string[];
}

/** The resume written again; the page shows it before anything changes. */
export function useRewriteResume() {
    return useMutation({
        mutationFn: (input: { resume: string; mode: Rewrite }) =>
            fetchApi<Rewritten>('profile/rewrite', input, 'POST')
    });
}
