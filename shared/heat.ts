import type { Heat } from './jobs.js';
import * as words from './heat-words.js';

// Is this posting still worth the time? How long it has been up settles
// it, alone, so the level and its reason never disagree. What the text
// says is told next to it and moves nothing. The sources, and what is
// only judgement: doc/research/hot-and-cold-jobs.md.

export interface Postable {
    title: string;
    description: string;
    /** "greenhouse:acme", "remoteok", "web"… */
    source: string;
    hirer: string | null;
    /** The earliest date a site gave. */
    first_posted_on: string | null;
    posted_on: string | null;
    /** When it was first seen. */
    utc_created_on: string | Date;
    reposts: number;
    pool: boolean;
}

/** Each has a text under `heatWhy` in i18n. */
export const HEAT_CODES = [
    'first_week', 'still_hiring', 'past_usual_time', 'no_date_seen_today',
    'no_date_seen_days_ago', 'created_not_published', 'date_of_the_board',
    'starts_right_away', 'replaces_someone', 'first_hire',
    'several_openings', 'company_opened_jobs', 'vacancy_exists',
    'posted_times', 'posted_again', 'talent_pool', 'open_for_days',
    'always_hiring', 'urgent_for_days', 'staffing_firm_over_a_month',
    'scam_asks_you_to_pay', 'scam_only_by_chat', 'scam_free_email',
    'scam_short_link', 'scam_asks_for_documents', 'scam_run_their_code',
    'scam_easy_money'
] as const;

export type HeatCode = typeof HEAT_CODES[number];

export interface HeatReason {
    code: HeatCode;
    count?: number;
}

export interface Temperature {
    heat: Heat;
    /** First what explains the level, then what else is known. */
    why: HeatReason[];
}

const WEEK = 7;
// Hiring takes about forty days.
const MONTH = 30;
const DAY = 86_400_000;

const daysSince = (date: string | Date, now: Date) =>
    Math.max(0, Math.floor((now.getTime() - new Date(date).getTime()) / DAY));

const pick = (signs: [boolean, HeatReason][]) =>
    signs.filter(([applies]) => applies).map(([, reason]) => reason);

/** What looks like a scam. Empty when it is not enough. */
function scamSigns(text: string): HeatReason[] {
    if (words.PAY_TO_WORK.test(text)) {
        return [{ code: 'scam_asks_you_to_pay' }];
    }
    const signs = ([
        [words.CHAT_ONLY, 'scam_only_by_chat'],
        [words.FREE_MAIL, 'scam_free_email'],
        [words.SHORT_LINK, 'scam_short_link'],
        [words.ID_FIRST, 'scam_asks_for_documents'],
        [words.RUN_REPO, 'scam_run_their_code'],
        [words.EASY_MONEY, 'scam_easy_money']
    ] as [RegExp, HeatCode][])
        .filter(([pattern]) => pattern.test(text))
        .map(([, code]) => ({ code }));
    return signs.length > 1 ? signs : [];
}

/** The level by age alone. */
function levelOf(
    age: number, undated: HeatReason | null
): [Heat, HeatReason] {
    if (age > MONTH) {
        return ['cold', { code: 'past_usual_time' }];
    }
    if (undated) {
        return ['undated', undated];
    }
    return age <= WEEK
        ? ['hot', { code: 'first_week' }]
        : ['warm', { code: 'still_hiring' }];
}

/**
 * @param opened - engineering jobs the same company opened in the last
 *     two weeks, when its board is followed
 */
export function heatOf(
    job: Postable, opened = 0, now = new Date()
): Temperature {
    const text = `${job.title} ${job.description}`.replace(/\s+/g, ' ');
    const [system, slug] = job.source.split(':');
    const seen = daysSince(job.utc_created_on, now);
    const date = job.first_posted_on ?? job.posted_on;
    const told = date ? daysSince(date, now) : 0;
    // Lever gives the day the record was made, often years before it
    // went up: a recent one says something, an old one does not.
    const isMade = system === 'lever' && told > MONTH;
    const age = isMade ? seen : Math.max(seen, told);
    const isUrgent = words.URGENT.test(text);
    const reposted: HeatReason = {
        code: 'posted_times', count: job.reposts + 1
    };

    const scam = scamSigns(text);
    const sure = [...scam, ...pick([
        [job.pool || words.POOL_TITLE.test(job.title)
            || words.NOT_OPEN.test(text), { code: 'talent_pool' }]
    ])];
    // Age alone is not one: good companies hire for the same job all year.
    const hints = pick([
        [age > 90, { code: 'open_for_days', count: age }],
        [job.reposts > 1, reposted],
        [words.ALWAYS.test(text), { code: 'always_hiring' }],
        [isUrgent && age > MONTH, { code: 'urgent_for_days', count: age }],
        [job.hirer === 'agency' && age > MONTH,
            { code: 'staffing_firm_over_a_month' }]
    ]);
    if (sure.length || hints.length > 1) {
        return { heat: 'ghost', why: sure.length ? sure : hints };
    }

    const [heat, reason] = levelOf(age, isMade
        ? { code: 'created_not_published' }
        : date ? null : seen
            ? { code: 'no_date_seen_days_ago', count: seen }
            : { code: 'no_date_seen_today' });
    return {
        heat,
        why: [reason, ...pick([
            [heat === 'hot' && !slug, { code: 'date_of_the_board' }],
            [isUrgent && age <= MONTH, { code: 'starts_right_away' }],
            [words.BACKFILL.test(text), { code: 'replaces_someone' }],
            [words.FIRST_TITLE.test(job.title) || words.FIRST.test(text),
                { code: 'first_hire' }],
            [words.SEVERAL.test(text), { code: 'several_openings' }],
            [opened >= 3, { code: 'company_opened_jobs', count: opened }],
            [words.EXISTING.test(text), { code: 'vacancy_exists' }],
            [job.reposts > 1, reposted],
            [job.reposts === 1, { code: 'posted_again' }]
        ])]
    };
}
