import { z } from 'zod';
import type { Rewrite } from '../../shared/review.js';
import { fill } from './fill.js';
import type { Asks } from './parts.js';

const rewriteAnswer = z.object({ text: z.string() });

export function rewritePrompt(
    mode: Rewrite, resume: string
): Asks<typeof rewriteAnswer> {
    return {
        event: 'ResumeRewrite',
        task: `rewrite the resume, ${mode}`,
        schema: rewriteAnswer,
        prompt: fill('rewrite/index', {
            task: fill(`rewrite/${mode}`), resume
        })
    };
}
