import type { Heat } from '../jobs.js';
import { PlainText, type Matcher } from '../parser/phrases.js';
import * as words from '../parser/words/heat.js';

export interface Postable {
    title: string;
    description: string;
    source: string;
    hirer: string | null;
    first_posted_on: string | null;
    posted_on: string | null;
    utc_created_on: string | Date;
    reposts: number;
    pool: boolean;
}

type HeatCode =
    | 'first_week' | 'still_hiring' | 'past_usual_time' | 'no_date_seen_today'
    | 'no_date_seen_days_ago' | 'created_not_published' | 'date_of_the_board'
    | 'starts_right_away' | 'replaces_someone' | 'first_hire'
    | 'several_openings' | 'company_opened_jobs' | 'vacancy_exists'
    | 'posted_times' | 'posted_again' | 'talent_pool' | 'open_for_days'
    | 'always_hiring' | 'urgent_for_days' | 'staffing_firm_over_a_month'
    | 'scam_asks_you_to_pay' | 'scam_only_by_chat' | 'scam_free_email'
    | 'scam_short_link' | 'scam_asks_for_documents' | 'scam_run_their_code'
    | 'scam_easy_money';

export interface HeatReason {
    code: HeatCode;
    count?: number;
}

interface Temperature {
    heat: Heat;
    why: HeatReason[];
}

const WEEK = 7;
const MONTH = 30;
const DAY = 86_400_000;
const MAX_OPEN_DAYS = 90;
const MIN_COMPANY_OPENINGS = 3;

const daysSince = (date: string | Date, now: Date) =>
    Math.max(0, Math.floor((now.getTime() - new Date(date).getTime()) / DAY));

const pick = (signs: [boolean, HeatReason][]) =>
    signs.filter(([applies]) => applies).map(([, reason]) => reason);

function scamSigns(text: PlainText): HeatReason[] {
    if (words.PAY_TO_WORK.areIn(text)) {
        return [{ code: 'scam_asks_you_to_pay' }];
    }
    const signs = ([
        [words.CHAT_ONLY, 'scam_only_by_chat'],
        [words.FREE_MAIL, 'scam_free_email'],
        [words.SHORT_LINK, 'scam_short_link'],
        [words.ID_FIRST, 'scam_asks_for_documents'],
        [words.RUN_REPO, 'scam_run_their_code'],
        [words.EASY_MONEY, 'scam_easy_money']
    ] as [Matcher, HeatCode][])
        .filter(([matcher]) => matcher.areIn(text))
        .map(([, code]) => ({ code }));
    return signs.length > 1 ? signs : [];
}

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

function undatedReason(
    isCreationDate: boolean, date: string | null, seenDays: number
): HeatReason | null {
    if (isCreationDate) {
        return { code: 'created_not_published' };
    }
    if (date) {
        return null;
    }
    return seenDays
        ? { code: 'no_date_seen_days_ago', count: seenDays }
        : { code: 'no_date_seen_today' };
}

export function heatOf(
    job: Postable, opened = 0, now = new Date()
): Temperature {
    const title = new PlainText(job.title);
    const text = new PlainText(`${job.title} ${job.description}`);
    const [system, slug] = job.source.split(':');
    const seenDays = daysSince(job.utc_created_on, now);
    const date = job.first_posted_on ?? job.posted_on;
    const postedDays = date ? daysSince(date, now) : 0;
    const isCreationDate = system === 'lever' && postedDays > MONTH;
    const age = isCreationDate ? seenDays : Math.max(seenDays, postedDays);
    const isUrgent = words.URGENT.areIn(text);
    const reposted: HeatReason = {
        code: 'posted_times', count: job.reposts + 1
    };

    const sure = [...scamSigns(text), ...pick([
        [job.pool || words.POOL_TITLE.areIn(title)
            || words.NOT_OPEN.areIn(text), { code: 'talent_pool' }]
    ])];
    const hints = pick([
        [age > MAX_OPEN_DAYS, { code: 'open_for_days', count: age }],
        [job.reposts > 1, reposted],
        [words.ALWAYS.areIn(text), { code: 'always_hiring' }],
        [isUrgent && age > MONTH, { code: 'urgent_for_days', count: age }],
        [job.hirer === 'agency' && age > MONTH,
            { code: 'staffing_firm_over_a_month' }]
    ]);
    if (sure.length || hints.length > 1) {
        return { heat: 'ghost', why: sure.length ? sure : hints };
    }

    const [heat, reason] = levelOf(
        age, undatedReason(isCreationDate, date, seenDays)
    );
    return {
        heat,
        why: [reason, ...pick([
            [heat === 'hot' && !slug, { code: 'date_of_the_board' }],
            [isUrgent && age <= MONTH, { code: 'starts_right_away' }],
            [words.BACKFILL.areIn(text), { code: 'replaces_someone' }],
            [words.FIRST_TITLE.areIn(title) || words.FIRST.areIn(text),
                { code: 'first_hire' }],
            [words.SEVERAL.areIn(text), { code: 'several_openings' }],
            [opened >= MIN_COMPANY_OPENINGS,
                { code: 'company_opened_jobs', count: opened }],
            [words.EXISTING.areIn(text), { code: 'vacancy_exists' }],
            [job.reposts > 1, reposted],
            [job.reposts === 1, { code: 'posted_again' }]
        ])]
    };
}
