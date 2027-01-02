import type { TFunction } from 'i18next';
import type en from '@/i18n/locales/en';
import { daysUntil, formatCalendarDate, formatRelativeDay } from '@/lib/utils';
import { APPLIED, type Applied, type Job } from '@shared/jobs';
import type { HeatCode, HeatReason } from '@shared/jobs';

export function areaName(t: TFunction, area: string): string {
    return t(`areas.${area as keyof typeof en.areas}`, { defaultValue: area });
}

type TextCode = Exclude<HeatCode, 'first_week' | 'still_hiring'>;

const SAID_BY_THE_DATE: HeatCode[] = ['first_week', 'still_hiring'];

const addsToTheDate = (
    reason: HeatReason
): reason is HeatReason & { code: TextCode } =>
    !SAID_BY_THE_DATE.includes(reason.code);

export function heatText(t: TFunction, why: HeatReason[]): string {
    return why.filter(addsToTheDate)
        .map(({ code, count }) => t(`heatWhy.${code}`, { count }))
        .join('. ');
}

export const ELIGIBLE_TONES = { yes: 'go', unclear: 'maybe', no: 'blocker' } as const;

export const isApplied = (job: Job): boolean =>
    APPLIED.some(status => status === job.status);

export const sentOn = (job: Job): string | null =>
    isApplied(job) ? job.applied_on : null;

export function ago(t: TFunction, day: string | null): string {
    if (!day) {
        return '';
    }
    const days = Math.floor((Date.now() - new Date(day).getTime()) / 86_400_000);
    if (days <= 0) {
        return t('ago.today');
    }
    if (days < 14) {
        return t('ago.days', { count: days });
    }
    return days < 60
        ? t('ago.weeks', { count: Math.floor(days / 7) })
        : t('ago.months', { count: Math.floor(days / 30) });
}

export const postedOn = (job: Job): string | null =>
    job.first_posted_on ?? job.posted_on;

export const titleWithDate = ({ title, applied_on }: Applied): string =>
    applied_on ? `${title}, ${formatCalendarDate(applied_on)}` : title;

export function whereOf(t: TFunction, job: Job): string {
    const place = job.regions.map(region => t(`regions.${region}`)).join(', ')
        || job.location;
    const saysRemote = job.remote === 'remote' && /remot/i.test(place);
    const mode = job.remote && job.remote !== 'unclear' && !saysRemote
        && t(`remote.${job.remote}`);
    return [mode, place].filter(Boolean).join(', ');
}

export function payOf(job: Job): string {
    return /\d/.test(job.salary) ? job.salary : '';
}

export function sortSkills(skills: string[], mine: Set<string>): {
    skill: string; mine: boolean;
}[] {
    return skills
        .map(skill => ({ skill, mine: mine.has(skill.toLowerCase()) }))
        .sort((a, b) => Number(b.mine) - Number(a.mine));
}

const KNOWN_SKILLS: [RegExp, string][] = [
    [/c#|\.net/, 'c#/.net'],
    [/^node/, 'node.js'],
    [/^postgres/, 'postgresql'],
    [/sql/, 'sql']
];

export function mySkills(skills: string[] = []): Set<string> {
    const set = new Set<string>();
    for (const skill of skills) {
        const name = skill.toLowerCase().trim();
        set.add(name);
        for (const [spelling, known] of KNOWN_SKILLS) {
            if (spelling.test(name)) {
                set.add(known);
            }
        }
    }
    return set;
}

const LAST_DAYS = 3;

interface Deadline {
    day: string;
    when: string;
    tone: 'blocker' | 'maybe' | 'quiet';
    over: boolean;
}

function deadlineTone(days: number): Deadline['tone'] {
    if (days < 0) {
        return 'blocker';
    }
    return days <= LAST_DAYS ? 'maybe' : 'quiet';
}

export function deadlineOf(job: Job): Deadline | null {
    const { status, apply_by: day } = job;
    if (!day || job.utc_closed_on || status !== 'new') {
        return null;
    }
    const days = daysUntil(day);
    return {
        day,
        when: formatRelativeDay(day),
        over: days < 0,
        tone: deadlineTone(days)
    };
}
