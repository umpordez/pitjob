import type { Provider } from './settings.js';

/** Where the first run stands, and what was found on this computer. */
export interface Setup {
    /** An AI is picked. */
    has_ai: boolean;
    /** There is a resume, or titles and skills. */
    has_profile: boolean;
    has_jobs: boolean;
    /** A search ran at least once. */
    has_hunted: boolean;
    found: {
        /** The `claude` command answers. */
        claude_code: boolean;
        /** ANTHROPIC_API_KEY is set. */
        anthropic_key: boolean;
        /** OPENAI_API_KEY is set. */
        openai_key: boolean;
        /** GEMINI_API_KEY is set. */
        gemini_key: boolean;
        /** DEEPSEEK_API_KEY is set. */
        deepseek_key: boolean;
    };
    /** The best AI of the ones found, 'none' when there is none. */
    suggested: Provider;
}
