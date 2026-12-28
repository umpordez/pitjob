export const REVIEWERS = ['recruiter', 'engineer', 'editor'] as const;

export type Reviewer = typeof REVIEWERS[number];

export const SEVERITIES = ['high', 'medium', 'low'] as const;

export type Severity = typeof SEVERITIES[number];

export interface Finding {
    severity: Severity;
    quote: string;
    problem: string;
    fix: string;
}

export interface Report {
    reviewer: Reviewer;
    score: number | null;
    summary: string;
    findings: Finding[];
    error: string;
}

export interface ResumeReview {
    reports: Report[];
}

export const REWRITES = ['humanize', 'tighten'] as const;

export type Rewrite = typeof REWRITES[number];
