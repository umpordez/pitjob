/**
 * claudeCode: the `claude` command of this computer, no key needed.
 * anthropic: the Claude API, with a key.
 * deepseek: cheaper, but cannot search the web.
 */
export const PROVIDERS = ['none', 'claudeCode', 'anthropic', 'deepseek'] as const;

export type Provider = typeof PROVIDERS[number];

export interface SettingsInput {
    provider: Provider;
    /** Empty uses the provider's default. */
    model: string;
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
    deepseek_key?: string;
}

export interface SourceInfo {
    id: string;
    label: string;
    url: string;
}

export interface Settings extends SettingsInput {
    has_anthropic_key: boolean;
    has_deepseek_key: boolean;
    /** The `claude` command was found on this computer. */
    has_claude_code: boolean;
    /** Every job site the app knows. */
    all_sources: SourceInfo[];
}
