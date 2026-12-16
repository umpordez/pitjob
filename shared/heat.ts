import type { Heat } from './jobs.js';
import * as words from './heat-words.js';

// Is this posting worth the time today? The rules, their sources and
// which of the numbers are only judgement are in
// doc/research/hot-and-cold-jobs.md.

export interface Postable {
    title: string;
    description: string;
    /** "greenhouse:acme", "remoteok", "web"… */
    source: string;
    regions: string[];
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
    'posted_today', 'posted_days_ago', 'first_week', 'likely_interviewing',
    'up_for_weeks', 'past_usual_time', 'first_wave_gone', 'open_for_days',
    'no_date_seen_today', 'no_date_seen_days_ago', 'date_of_the_board',
    'created_not_published', 'open_where_you_live', 'starts_right_away',
    'replaces_someone', 'first_hire', 'several_openings',
    'company_opened_jobs', 'vacancy_exists', 'straight_to_company',
    'staffing_firm', 'posted_times', 'posted_again', 'talent_pool',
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
    points: number;
    why: HeatReason[];
}

const DAY = 86_400_000;

const daysSince = (date: string | Date, now: Date) =>
    Math.max(0, Math.floor((now.getTime() - new Date(date).getTime()) / DAY));

/** Points for the age, and how to say it. */
function ageRule(age: number): [number, HeatReason] {
    const [points, code]: [number, HeatCode] = age === 0
        ? [30, 'posted_today']
        : age <= 2 ? [30, 'posted_days_ago']
            : age <= 7 ? [20, 'first_week']
                : age <= 14 ? [5, 'likely_interviewing']
                    : age <= 30 ? [0, 'up_for_weeks']
                        : age <= 60 ? [-15, 'past_usual_time']
                            : age <= 90 ? [-25, 'first_wave_gone']
                                : [-35, 'open_for_days'];
    return [points, { code, count: age }];
}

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

/**
 * @param opened - engineering jobs the same company opened in the last
 *     two weeks, when its board is followed
 * @param home - the regions that say where the person lives
 */
export function heatOf(
    job: Postable, opened = 0, home: string[] = [], now = new Date()
): Temperature {
    const text = `${job.title} ${job.description}`.replace(/\s+/g, ' ');
    const [system, slug] = job.source.split(':');
    const isBoard = !!slug;
    // Lever gives the day the record was made, often years before.
    const isDated = isBoard && system !== 'lever';
    const seen = daysSince(job.utc_created_on, now);
    const told = job.first_posted_on ?? job.posted_on;
    const age = Math.max(seen, told ? daysSince(told, now) : 0);
    const trusted = isDated && told ? age : seen;
    const isAgency = job.hirer === 'agency';
    const isUrgent = words.URGENT.test(text);

    let [points, line] = ageRule(age);
    let isBorrowed = false;
    if (!told) {
        points = -5;
        line = seen
            ? { code: 'no_date_seen_days_ago', count: seen }
            : { code: 'no_date_seen_today' };
    } else if (!isBoard && points > 0) {
        points = Math.round(points / 2);
        isBorrowed = true;
    } else if (isBoard && !isDated && seen <= 30 && points < -15) {
        points = -15;
        line = { code: 'created_not_published' };
    }
    const why: [number, HeatReason][] = [[points, line]];
    if (isBorrowed) {
        why.push([points, { code: 'date_of_the_board' }]);
    }

    const good: [boolean, number, HeatCode][] = [
        [job.regions.some(one => home.includes(one)), 10,
            'open_where_you_live'],
        [isUrgent && age <= 14, 10, 'starts_right_away'],
        [words.BACKFILL.test(text), 10, 'replaces_someone'],
        [words.FIRST_TITLE.test(job.title) || words.FIRST.test(text), 10,
            'first_hire'],
        [words.SEVERAL.test(text), 5, 'several_openings'],
        [opened >= 3, 5, 'company_opened_jobs'],
        [words.EXISTING.test(text), 5, 'vacancy_exists'],
        [isBoard, 5, 'straight_to_company']
    ];
    let bonus = 0;
    for (const [applies, more, code] of good) {
        if (applies) {
            bonus += more;
            why.push([more, code === 'company_opened_jobs'
                ? { code, count: opened }
                : { code }]);
        }
    }
    if (isAgency) {
        points -= 10;
        why.push([-10, { code: 'staffing_firm' }]);
    }
    if (job.reposts) {
        const less = job.reposts > 1 ? 15 : 5;
        points -= less;
        why.push([-less, job.reposts > 1
            ? { code: 'posted_times', count: job.reposts + 1 }
            : { code: 'posted_again' }]);
    }
    points += 50 + Math.min(20, bonus);

    const openFor: HeatReason = { code: 'open_for_days', count: trusted };
    const pick = (signs: [boolean, HeatReason][]) =>
        signs.filter(([applies]) => applies).map(([, reason]) => reason);
    const sure = pick([
        [job.pool || words.POOL_TITLE.test(job.title)
            || words.NOT_OPEN.test(text), { code: 'talent_pool' }],
        [trusted > 180, openFor]
    ]);
    const hints = pick([
        [trusted > 90, openFor],
        [job.reposts > 1, { code: 'posted_times', count: job.reposts + 1 }],
        [words.ALWAYS.test(text), { code: 'always_hiring' }],
        [isUrgent && trusted > 30, { code: 'urgent_for_days', count: trusted }],
        [isAgency && trusted > 30, { code: 'staffing_firm_over_a_month' }]
    ]);
    const warning = scamSigns(text);

    if (sure.length || hints.length > 1) {
        return {
            heat: 'ghost', points: Math.min(points, 20),
            why: [...warning, ...sure.length ? sure : hints]
        };
    }
    const heat = points >= 75 && age <= 14 && !warning.length
        ? 'hot'
        : points >= 50 ? 'warm' : 'cold';
    return {
        heat,
        points,
        // First what explains the level, then the rest.
        why: [...warning, ...why
            .sort(([a], [b]) => heat === 'cold' ? a - b : b - a)
            .map(([, reason]) => reason)]
    };
}
