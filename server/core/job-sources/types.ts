import type { Profile } from '../../shared/profile.js';

export interface FoundJob {
    external_id: string;
    url: string;
    title: string;
    company: string;
    location: string;
    salary: string;
    description: string;
    posted_on: string | null;
    apply_by?: string | null;
    pool?: boolean;
    company_site?: string;
    board?: string;
    via?: string;
}

export interface Source {
    id: string;
    label: string;
    url: string;
    find(profile: Profile, signal: AbortSignal): Promise<FoundJob[]>;
    complete?: boolean;
}

export interface Board {
    api: (slug: string) => string;
    spare?: (slug: string) => string;
    parse: (data: unknown, slug: string) => FoundJob[];
    detail?: (slug: string, id: string) => string;
    fill?: (data: unknown, job: FoundJob) => FoundJob;
}
