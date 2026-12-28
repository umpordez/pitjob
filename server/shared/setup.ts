import type { Provider } from './settings.js';

export interface Setup {
    has_ai: boolean;
    has_profile: boolean;
    has_jobs: boolean;
    has_hunted: boolean;
    found: {
        claude_code: boolean;
        anthropic_key: boolean;
        openai_key: boolean;
        gemini_key: boolean;
        deepseek_key: boolean;
    };
    suggested: Provider;
}
