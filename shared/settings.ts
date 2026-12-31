import type { Locale } from './locales.js';

export const PROVIDERS = [
    'none', 'claudeCode', 'anthropic', 'openai', 'gemini', 'deepseek',
    'custom'
] as const;

export const KEYED = [
    'anthropic', 'openai', 'gemini', 'deepseek', 'custom'
] as const;

export type Keyed = typeof KEYED[number];

export const isKeyed = (provider: Provider): provider is Keyed =>
    (KEYED as readonly string[]).includes(provider);

export type Provider = typeof PROVIDERS[number];

export interface SettingsInput {
    provider: Provider;
    model: string;
    custom_url: string;
    deepseek_scores: boolean;
    sources: string[];
    boards: string;
    auto_hours: number;
    morning_search: boolean;
    dev_mode: boolean;
    kept_agencies: string[];
    locale: Locale;
}

export interface SettingsChanges extends Partial<SettingsInput> {
    anthropic_key?: string;
    openai_key?: string;
    gemini_key?: string;
    deepseek_key?: string;
    custom_key?: string;
    search_key?: string;
}

interface SourceInfo {
    id: string;
    label: string;
    url: string;
}

export interface SourceStats {
    id: string;
    jobs: number;
    scored: number;
    good: number;
    maybe: number;
    error: string;
}

export interface Agency {
    name: string;
    label: string;
    jobs: number;
    kept: boolean;
}

export interface BoardFound {
    id: string;
    url: string;
    jobs: number;
}

export interface ModelList {
    models: string[];
    fallback: string;
}

export interface Settings extends SettingsInput {
    has_key: Record<Keyed, boolean>;
    can_search: boolean;
    has_search_key: boolean;
    has_claude_code: boolean;
    all_sources: SourceInfo[];
}
