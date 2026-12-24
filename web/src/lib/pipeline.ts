import { isDue, payOf } from '@/components/job-facts';
import { daysUntil } from '@/lib/utils';
import type { Job } from '@shared/jobs';
import { plain } from '@shared/versions';

const QUIET_DAYS = 21;

export const isQuiet = (job: Job): boolean => job.status === 'applied'
    && !!job.applied_on && daysUntil(job.applied_on) <= -QUIET_DAYS;

export const lastMove = (job: Job): string =>
    (job.status === 'applied' && job.applied_on) || job.utc_status_on;

export const PIPELINE_FILTERS = {
    favorite: job => job.favorite,
    reminder: job => !!job.follow_up_on,
    quiet: isQuiet,
    closed: job => !!job.utc_closed_on,
    pay: job => !!payOf(job)
} satisfies Record<string, (job: Job) => boolean>;

export type PipelineFilter = keyof typeof PIPELINE_FILTERS;

export const FILTER_NAMES = Object.keys(PIPELINE_FILTERS) as PipelineFilter[];

const latest = (a: Job, b: Job) =>
    Date.parse(lastMove(b)) - Date.parse(lastMove(a));

export const PIPELINE_SORTS = {
    latest: (a, b) => Number(isDue(b)) - Number(isDue(a))
        || Number(b.favorite) - Number(a.favorite) || latest(a, b),
    oldest: (a, b) => latest(b, a),
    score: (a, b) => (b.score ?? -1) - (a.score ?? -1) || latest(a, b),
    company: (a, b) => a.company.localeCompare(b.company) || latest(a, b)
} satisfies Record<string, (a: Job, b: Job) => number>;

export type PipelineSort = keyof typeof PIPELINE_SORTS;

export const SORT_NAMES = Object.keys(PIPELINE_SORTS) as PipelineSort[];

const textOf = (job: Job): string => plain([
    job.title, job.company, job.client?.name, job.notes, job.location,
    job.salary, ...job.tags, ...job.skills
].join(' '));

export function searchJobs(jobs: Job[], search: string): Job[] {
    const words = plain(search).split(/\s+/).filter(Boolean);
    return words.length
        ? jobs.filter(job => {
            const text = textOf(job);
            return words.every(word => text.includes(word));
        })
        : jobs;
}
