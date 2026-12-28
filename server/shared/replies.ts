import type { Job, Status } from './jobs.js';

export const REPLY_KINDS = [
    'rejection', 'interview', 'test', 'question', 'offer', 'received', 'other'
] as const;

export type ReplyKind = typeof REPLY_KINDS[number];

export interface ReplyRead {
    kind: ReplyKind;
    company: string;
    title: string;
    summary: string;
    automatic: boolean;
    received_on: string | null;
    next_on: string | null;
    draft: string;
}

export type ReplyMatch = Pick<
    Job, 'id' | 'title' | 'company' | 'status' | 'applied_on' | 'follow_up_on'
>;

export interface ReplyFound {
    reply: ReplyRead;
    matches: ReplyMatch[];
    best: string | null;
}

export interface ReplyInput {
    job_id: string | null;
    company: string;
    title: string;
    kind: ReplyKind;
    summary: string;
    message: string;
    received_on: string | null;
    applied_on: string | null;
    follow_up_on: string | null;
}

export type ReplyNext = Pick<Job, 'id' | 'title' | 'company' | 'score' | 'verdict'>;

export interface ReplySaved {
    job: Job;
    next: ReplyNext[];
}

const BEFORE_SENT: Status[] = ['new', 'saved', 'archived'];

export function statusAfter(kind: ReplyKind, now: Status): Status {
    if (kind === 'rejection') {
        return 'rejected';
    }
    if (kind === 'offer' || now === 'offer') {
        return 'offer';
    }
    if (kind === 'interview' || kind === 'test') {
        return 'interview';
    }
    return BEFORE_SENT.includes(now) ? 'applied' : now;
}
