export interface Chat {
    id: string;
    title: string;
    working: boolean;
    utc_created_on: string;
    utc_updated_on: string;
}

export interface ChatStep {
    tool: string;
    detail?: string;
    label?: string;
    ok: boolean;
    changed: boolean;
}

export interface ChatMessage {
    id: string;
    role: 'user' | 'assistant';
    text: string;
    steps: ChatStep[];
    utc_created_on: string;
}

export interface ChatInput {
    text: string;
    job_id?: string;
}

export type ChatEvent =
    | { type: 'doing'; tool: string; detail: string }
    | { type: 'step'; step: ChatStep }
    | { type: 'message'; message: ChatMessage }
    | { type: 'stopped' }
    | { type: 'error'; code: string; detail: string };
