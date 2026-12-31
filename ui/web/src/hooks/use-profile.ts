import { useState } from 'react';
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

export function useProfileValues(profile: Profile) {
    const [values, setValues] = useState<ProfileInput>(() => {
        const {
            name, headline, location, resume, wants, avoid, voice, video, titles, skills,
            terms, cases
        } = profile;
        return {
            name, headline, location, resume, wants, avoid, voice, video, titles, skills,
            terms, cases
        };
    });
    return {
        values,
        setValues,
        change: (changes: Partial<ProfileInput>) =>
            setValues(current => ({ ...current, ...changes }))
    };
}

export function useSaveProfile() {
    return useMutation({
        mutationFn: (changes: Partial<ProfileInput>) =>
            fetchApi<{ profile: Profile }>('profile', changes, 'PATCH'),
        onSuccess: () => invalidate(KEY)
    });
}

export function useGuessProfile() {
    return useMutation({
        mutationFn: async (resume: string) => (await fetchApi<{ guess: ProfileGuess }>(
            'profile/guess', { resume }, 'POST'
        )).guess
    });
}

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

export function useReviewResume() {
    return useMutation({
        mutationFn: async (resume: string) => (await fetchApi<{ review: ResumeReview }>(
            'profile/review', { resume }, 'POST'
        )).review
    });
}

export interface Rewritten {
    text: string;
    added: string[];
}

export function useRewriteResume() {
    return useMutation({
        mutationFn: (input: { resume: string; mode: Rewrite }) =>
            fetchApi<Rewritten>('profile/rewrite', input, 'POST')
    });
}
