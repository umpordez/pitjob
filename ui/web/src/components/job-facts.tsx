import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Tag } from '@/components/page';
import { daysUntil, formatDay, formatRelativeDay } from '@/lib/utils';
import { WAITING, type Job } from '@shared/jobs';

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

export function mySkills(skills: string[] = []): Set<string> {
    const set = new Set<string>();
    for (const skill of skills) {
        const name = skill.toLowerCase().trim();
        set.add(name);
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

const LAST_DAYS = 3;

export function deadlineOf(
    job: Pick<Job, 'status' | 'apply_by' | 'utc_closed_on'>
): { day: string; when: string; tone: 'blocker' | 'maybe' | 'quiet'; over: boolean } | null {
    const { status, apply_by: day } = job;
    if (!day || job.utc_closed_on || !['new', 'saved'].includes(status)) {
        return null;
    }
    const days = daysUntil(day);
    return {
        day,
        when: formatRelativeDay(day),
        over: days < 0,
        tone: days < 0 ? 'blocker' : days <= LAST_DAYS ? 'maybe' : 'quiet'
    };
}

export function DeadlineTag({ job }: { job: Job }) {
    const { t } = useTranslation();
    const deadline = deadlineOf(job);
    return deadline && (
        <Tag tone={deadline.tone}>
            <span title={deadline.when}>
                {t(deadline.over ? 'deadline.over' : 'deadline.until', {
                    date: formatDay(deadline.day)
                })}
            </span>
        </Tag>
    );
}

export function isDue(job: Pick<Job, 'status' | 'follow_up_on'>): boolean {
    return WAITING.some(status => status === job.status)
        && !!job.follow_up_on && daysUntil(job.follow_up_on) <= 0;
}
