/**
 * claudeCode: the `claude` command of this computer, no key needed.
 * anthropic: the Claude API, with a key.
 * openai, gemini, deepseek: with a key; they cannot search the web.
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

/** Only Claude searches the web. */
export const SEARCHERS: readonly Provider[] = ['claudeCode', 'anthropic'];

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
}

/** Keys go in but never come back out. */
export interface SettingsChanges extends Partial<SettingsInput> {
    anthropic_key?: string;
    openai_key?: string;
    gemini_key?: string;
    deepseek_key?: string;
    custom_key?: string;
}

export interface SourceInfo {
    id: string;
    label: string;
    url: string;
}

export interface Settings extends SettingsInput {
    /** A key is saved, or set in the environment. */
    has_key: Record<Keyed, boolean>;
    /** The `claude` command was found on this computer. */
    has_claude_code: boolean;
    /** Every job site the app knows. */
    all_sources: SourceInfo[];
}
