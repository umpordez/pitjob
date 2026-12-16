export interface Chat {
    id: string;
    /** The start of the first message. */
    title: string;
    /** An answer is on its way. */
    working: boolean;
    utc_created_on: string;
    utc_updated_on: string;
}

/** One thing the assistant did on the way to an answer. */
export interface ChatStep {
    /** Its text is under `chat.did` in i18n. */
    tool: string;
    /** What it was used on: "react, hot", "2". */
    detail?: string;
    /** The whole text, in English: only in conversations of 0.1. */
    label?: string;
    ok: boolean;
    /** It changed something, like the status of a job. */
    changed: boolean;
}

export interface ChatMessage {
    id: string;
    role: 'user' | 'assistant';
    /**
     * Light Markdown: paragraphs, lists, **bold** and links. A job is
     * a link to /jobs?job=<id>.
     */
    text: string;
    steps: ChatStep[];
    utc_created_on: string;
}

export interface ChatInput {
    text: string;
    /** The job on screen, for "this job". */
    job_id?: string;
}

/**
 * What /api/chats/:id/messages answers, to POST and to GET: one of
 * these per line, as they happen.
 */
export type ChatEvent =
    | { type: 'doing'; tool: string; detail: string }
    | { type: 'step'; step: ChatStep }
    | { type: 'message'; message: ChatMessage }
    | { type: 'stopped' }
    | { type: 'error'; code: string; detail: string };
