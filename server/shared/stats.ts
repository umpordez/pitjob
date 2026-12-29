import type { Status } from './jobs.js';

export interface Week {
    week: string;
    applied: number;
}

export interface Stats {
    counts: Record<Status, number>;
    favorites: number;
    applied: number;
    answered: number;
    replied: number;
    days_to_reply: number | null;
    weeks: Week[];
    follow_ups: {
        id: string;
        title: string;
        company: string;
        status: Status;
        follow_up_on: string;
    }[];
}
