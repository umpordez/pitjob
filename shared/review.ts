/**
 * Three readers of a resume, each looking for something else:
 * recruiter: 30 seconds and a filter by keywords;
 * engineer: the person who would hire, checking that it holds up;
 * editor: the wording, and above all what reads as written by an AI.
 */
export const REVIEWERS = ['recruiter', 'engineer', 'editor'] as const;

export type Reviewer = typeof REVIEWERS[number];

export const SEVERITIES = ['high', 'medium', 'low'] as const;

export type Severity = typeof SEVERITIES[number];

export interface Finding {
    severity: Severity;
    /** A piece of the resume as it is written, or '' for what is missing. */
    quote: string;
    problem: string;
    /** What to write in place of `quote`. '' when it is only advice. */
    fix: string;
}

export interface Report {
    reviewer: Reviewer;
    /** 0 to 100, null when this reviewer failed. */
    score: number | null;
    summary: string;
    findings: Finding[];
    error: string;
}

export interface ResumeReview {
    reports: Report[];
}

/** humanize: same facts, without the AI wording. tighten: shorter. */
export const REWRITES = ['humanize', 'tighten'] as const;

export type Rewrite = typeof REWRITES[number];
