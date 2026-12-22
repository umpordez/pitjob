import type { Status } from './jobs.js';

export interface Week {
    /** The Monday, "2026-12-14". */
    week: string;
    applied: number;
}

export interface Stats {
    counts: Record<Status, number>;
    /** Applications sent, whatever became of them. */
    applied: number;
    /** Of those, how many got to an interview or an offer. */
    answered: number;
    /** The last 8 weeks, oldest first, weeks with none included. */
    weeks: Week[];
    /** Not over, and the day they asked to be reminded came. */
    follow_ups: {
        id: string;
        title: string;
        company: string;
        status: Status;
        follow_up_on: string;
    }[];
}
