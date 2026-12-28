import { payOf } from '@/components/job-facts';
import { daysUntil } from '@/lib/utils';
import type { Job } from '@shared/jobs';
import { isVersion, plain } from '@shared/versions';

const QUIET_DAYS = 21;

export const isQuiet = (job: Job): boolean => job.status === 'applied'
    && !!job.applied_on && daysUntil(job.applied_on) <= -QUIET_DAYS;

const DAY_MS = 86_400_000;

const startOf = (day: string): number => new Date(`${day}T00:00`).getTime();

export function hasSentTime(job: Job): boolean {
    if (job.status !== 'applied' || !job.applied_on) {
        return false;
    }
    const sinceMidnight = Date.parse(job.utc_status_on) - startOf(job.applied_on);
    return sinceMidnight > 0 && sinceMidnight < DAY_MS;
}

const lastMove = (job: Job): number =>
    job.status === 'applied' && job.applied_on && !hasSentTime(job)
        ? startOf(job.applied_on)
        : Date.parse(job.utc_status_on);

const PIPELINE_FILTERS = {
    favorite: job => job.favorite,
    reminder: job => !!job.follow_up_on,
    quiet: isQuiet,
    closed: job => !!job.utc_closed_on,
    pay: job => !!payOf(job)
} satisfies Record<string, (job: Job) => boolean>;

type OwnFilter = keyof typeof PIPELINE_FILTERS;

export type PipelineFilter = OwnFilter | 'repeated';

export const FILTER_NAMES: PipelineFilter[] = [
    'repeated', ...Object.keys(PIPELINE_FILTERS) as OwnFilter[]
];

export type Repeats = Map<string, Job>;

export function repeatsIn(jobs: Job[]): Repeats {
    const repeats: Repeats = new Map();
    const firsts: Job[] = [];
    const sent = jobs.filter(job => job.applied_on)
        .sort((a, b) => (a.applied_on ?? '').localeCompare(b.applied_on ?? ''));
    for (const job of sent) {
        const first = firsts.find(other => isVersion(other, job));
        if (first) {
            repeats.set(job.id, first);
        } else {
            firsts.push(job);
        }
    }
    return repeats;
}

export const passes = (job: Job, name: PipelineFilter, repeats: Repeats): boolean =>
    name === 'repeated' ? repeats.has(job.id) : PIPELINE_FILTERS[name](job);

const latest = (a: Job, b: Job) => lastMove(b) - lastMove(a);

export const isFresh = (job: Job): boolean =>
    job.status === 'saved' && job.heat === 'hot' && !job.utc_closed_on;

export const PIPELINE_SORTS = {
    latest: (a, b) => Number(b.favorite) - Number(a.favorite)
        || Number(isFresh(b)) - Number(isFresh(a)) || latest(a, b),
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
