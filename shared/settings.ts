import type { Locale } from './locales.js';

/**
 * claudeCode: the `claude` command of this computer, no key needed.
 * anthropic: the Claude API, with a key.
 * openai, gemini, deepseek: with a key.
 * custom: any server that speaks the OpenAI chat API, by its address
 * (OpenRouter, Groq, Ollama on this computer...).
 */
export const PROVIDERS = [
    'none', 'claudeCode', 'anthropic', 'openai', 'gemini', 'deepseek',
    'custom'
] as const;

/** The ones that take a key. */
export const KEYED = [
    'anthropic', 'openai', 'gemini', 'deepseek', 'custom'
] as const;

export type Keyed = typeof KEYED[number];

export type Provider = typeof PROVIDERS[number];

export interface SettingsInput {
    provider: Provider;
    /** Empty uses the provider's default. */
    model: string;
    /** For "custom": where the server is, like http://localhost:11434/v1 */
    custom_url: string;
    /** Score jobs with DeepSeek even when Claude does the rest. */
    deepseek_scores: boolean;
    /** Ids of the job sites to read. Empty means all of them. */
    sources: string[];
    /**
     * Career pages to watch, one per line:
     * "greenhouse:acme", "lever:acme" or "ashby:acme".
     */
    boards: string;
    /** Search again every N hours while the app runs. 0 turns it off. */
    auto_hours: number;
    /** What the AI writes about a job comes in this language. */
    locale: Locale;
}

/** Keys go in but never come back out. */
export interface SettingsChanges extends Partial<SettingsInput> {
    anthropic_key?: string;
    openai_key?: string;
    gemini_key?: string;
    deepseek_key?: string;
    custom_key?: string;
    /** Of Tavily: searches the web for a custom AI. */
    search_key?: string;
}

export interface SourceInfo {
    id: string;
    label: string;
    url: string;
}

/** What a job site or a company board has brought so far. */
export interface SourceStats {
    /** As in jobs.source: "remotive", "greenhouse:acme". */
    id: string;
    jobs: number;
    /** Of those, the ones the AI has read. */
    scored: number;
    /** Of those, the ones it said to apply to. */
    good: number;
    /** And the ones worth a closer look. */
    maybe: number;
    /** Why the last hunt could not read it. Empty when it could. */
    error: string;
}

/** A company board that answered, to follow or not. */
export interface BoardFound {
    id: string;
    url: string;
    /** Open jobs on it now. */
    jobs: number;
}

export interface ModelList {
    models: string[];
    /** Used when no model is picked. Empty when the provider decides. */
    fallback: string;
}

export interface Settings extends SettingsInput {
    /** A key is saved, or set in the environment. */
    has_key: Record<Keyed, boolean>;
    /** The AI in use can search the web. */
    can_search: boolean;
    /** The search service has a key. */
    has_search_key: boolean;
    /** The `claude` command was found on this computer. */
    has_claude_code: boolean;
    /** Every job site the app knows. */
    all_sources: SourceInfo[];
}
