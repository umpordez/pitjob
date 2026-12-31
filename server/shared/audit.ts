export const AUDIT_KINDS = ['request', 'ai'] as const;

export type AuditKind = typeof AUDIT_KINDS[number];

export type RequestEvent = 'JobSiteRequest' | 'CompanyBoardRequest'
    | 'PageRequest' | 'BrowserPageRequest' | 'PostingCheckRequest'
    | 'WebSearchRequest';

export type AiEvent = 'JobScore' | 'JobTldr' | 'PostingRead' | 'ReplyRead'
    | 'CompanyResearch' | 'CompanyAngles' | 'OriginalsSearch'
    | 'WebSearchPlan' | 'JobWebSearch' | 'WebLookUp'
    | 'CoverLetterDraft' | 'WhyCompanyDraft' | 'AboutYouDraft'
    | 'ExperienceDraft' | 'PitchDraft' | 'MessageDraft' | 'ResumeDraft'
    | 'InterviewPrepDraft' | 'FormAnswerDraft'
    | 'ProfileGuess' | 'ProfileSiteRead' | 'ResumeReview' | 'ResumeRewrite'
    | 'PracticePack' | 'PracticeSet' | 'ChatAnswer' | 'AiTest';

export type AuditEvent = RequestEvent | AiEvent;

export type EventName =
    `${AuditEvent}${'Succeeded' | 'Failed'}`;

export interface AuditRow {
    id: string;
    kind: AuditKind;
    name: EventName;
    source: string;
    summary: string;
    error: string;
    utc_created_on: string;
}

export interface AuditEntry extends AuditRow {
    request: string;
    response: string;
}

export interface AuditPage {
    rows: AuditRow[];
    total: number;
}

export const hasFailed = ({ name }: Pick<AuditRow, 'name'>): boolean =>
    name.endsWith('Failed');
