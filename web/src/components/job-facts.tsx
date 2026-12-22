import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { daysUntil } from '@/lib/utils';
import { WAITING, type Job } from '@shared/jobs';

/** "3d", "2w", "4mo": how long ago a calendar day was. */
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

/** When it first went up: a renewed ad moves the other date forward. */
export const postedOn = (job: Job): string | null =>
    job.first_posted_on ?? job.posted_on;

/**
 * The few words that place a job: where and on what contract. Being
 * remote is what everybody looks for, so only the exception is said.
 */
export function useFactsLine() {
    const { t } = useTranslation();
    return (job: Job): string => [
        job.regions.length
            ? job.regions.map(region => t(`regions.${region}`)).join(' / ')
            : job.location,
        (job.remote === 'hybrid' || job.remote === 'onsite')
            && t(`remote.${job.remote}`),
        job.contract && t(`contracts.${job.contract}`)
    ].filter(Boolean).join(', ');
}

/** The AI sometimes writes "Not stated" where the pay would go. */
export function payOf(job: Job): string {
    return /\d/.test(job.salary) ? job.salary : '';
}

/** Skills of a posting, the ones the person has first. */
export function sortSkills(skills: string[], mine: Set<string>): {
    skill: string; mine: boolean;
}[] {
    return skills
        .map(skill => ({ skill, mine: mine.has(skill.toLowerCase()) }))
        .sort((a, b) => Number(b.mine) - Number(a.mine));
}

/** The person's skills, lowercase, with the ways postings write them. */
export function mySkills(skills: string[] = []): Set<string> {
    const set = new Set<string>();
    for (const skill of skills) {
        const name = skill.toLowerCase().trim();
        set.add(name);
        // "C#" and ".NET" are one chip on a posting; "node" is "Node.js".
        if (/c#|\.net/.test(name)) {
            set.add('c#/.net');
        }
        if (/^node/.test(name)) {
            set.add('node.js');
        }
        if (/^postgres/.test(name)) {
            set.add('postgresql');
        }
        if (/sql/.test(name)) {
            set.add('sql');
        }
    }
    return set;
}

/** Not over, and the day they asked to be reminded of it has come. */
export function isDue(job: Pick<Job, 'status' | 'follow_up_on'>): boolean {
    return WAITING.some(status => status === job.status)
        && !!job.follow_up_on && daysUntil(job.follow_up_on) <= 0;
}
