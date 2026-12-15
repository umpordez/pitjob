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

export interface Temperature {
    heat: Heat;
    points: number;
    why: string[];
}

const DAY = 86_400_000;

const daysSince = (date: string | Date, now: Date) =>
    Math.max(0, Math.floor((now.getTime() - new Date(date).getTime()) / DAY));

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

/** Points for the age, and how to say it. */
function ageRule(age: number): [number, string] {
    if (age === 0) {
        return [30, 'Posted today: most people apply in the first two days'];
    }
    if (age <= 2) {
        return [30, `Posted ${days(age)} ago: most people apply in the `
            + 'first two'];
    }
    if (age <= 7) {
        return [20, `Up for ${days(age)}: still in its first week`];
    }
    if (age <= 14) {
        return [5, `Up for ${days(age)}: probably interviewing`];
    }
    if (age <= 30) {
        return [0, `Up for ${days(age)}: hiring takes about 40`];
    }
    if (age <= 60) {
        return [-15, `Open ${days(age)}: past the usual time to hire`];
    }
    return age <= 90
        ? [-25, `Open ${days(age)}: the first wave is long gone`]
        : [-35, `Open ${days(age)}`];
}

/** What looks like a scam, in words. Empty when it is not enough. */
function scamSigns(text: string): string[] {
    if (words.PAY_TO_WORK.test(text)) {
        return ['asks you to pay'];
    }
    const signs = ([
        [words.CHAT_ONLY, 'talks only by chat app'],
        [words.FREE_MAIL, 'a free email address'],
        [words.SHORT_LINK, 'a shortened link'],
        [words.ID_FIRST, 'asks for documents or bank details'],
        [words.RUN_REPO, 'asks you to run their code'],
        [words.EASY_MONEY, 'promises easy money']
    ] as [RegExp, string][])
        .filter(([pattern]) => pattern.test(text)).map(([, sign]) => sign);
    return signs.length > 1 ? signs : [];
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
    if (!told) {
        points = -5;
        line = `No date: we first saw it ${seen
            ? `${days(seen)} ago`
            : 'today'}`;
    } else if (!isBoard && points > 0) {
        points = Math.round(points / 2);
        line += ". The date is the job board's, it may be older";
    } else if (isBoard && !isDated && seen <= 30 && points < -15) {
        points = -15;
        line = 'Lever tells when it was created, not published';
    }
    const why: [number, string][] = [[points, line]];

    const good: [boolean, number, string][] = [
        [job.regions.some(one => one === 'brazil' || one === 'latam'), 10,
            'Open to where you live: smaller pool'],
        [isUrgent && age <= 14, 10, 'Says it starts right away'],
        [words.BACKFILL.test(text), 10,
            'Replaces someone: the seat already exists'],
        [words.FIRST_TITLE.test(job.title) || words.FIRST.test(text), 10,
            'You would talk to whoever decides'],
        [words.SEVERAL.test(text), 5, 'More than one opening'],
        [opened >= 3, 5, `They opened ${opened} engineering jobs in two weeks`],
        [words.EXISTING.test(text), 5, 'States that the vacancy exists'],
        [isBoard, 5, 'Straight to the company']
    ];
    let bonus = 0;
    for (const [applies, more, reason] of good) {
        if (applies) {
            bonus += more;
            why.push([more, reason]);
        }
    }
    if (isAgency) {
        points -= 10;
        why.push([-10, 'Staffing firm: the client may not be named']);
    }
    if (job.reposts) {
        const less = job.reposts > 1 ? 15 : 5;
        points -= less;
        why.push([-less, job.reposts > 1
            ? `Posted ${job.reposts + 1} times`
            : 'Posted again']);
    }
    points += 50 + Math.min(20, bonus);

    const sure = [
        (job.pool || words.POOL_TITLE.test(job.title)
            || words.NOT_OPEN.test(text))
            && 'The company says it is a talent pool',
        trusted > 180 && `Open ${days(trusted)}`
    ].filter(one => one !== false);
    const hints = [
        trusted > 90 && `Open ${days(trusted)}`,
        job.reposts > 1 && `Posted ${job.reposts + 1} times`,
        words.ALWAYS.test(text) && 'Says it is always hiring',
        isUrgent && trusted > 30 && `Urgent for ${days(trusted)}`,
        isAgency && trusted > 30 && 'Staffing firm, open for over a month'
    ].filter(one => one !== false);
    const scam = scamSigns(text);
    const warning = scam.length
        ? [`Check before answering: ${scam.join(', ')}`]
        : [];

    if (sure.length || hints.length > 1) {
        return {
            heat: 'ghost', points: Math.min(points, 20),
            why: [...warning, ...sure.length ? sure : hints]
        };
    }
    const heat = points >= 75 && age <= 14 && !scam.length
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
