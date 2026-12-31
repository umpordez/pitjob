import { z } from 'zod';
import { fill } from './fill.js';
import type { Asks } from './parts.js';

const siteAnswer = z.object({ text: z.string() });

export function sitePrompt(url: string): Asks<typeof siteAnswer> {
    return {
        event: 'ProfileSiteRead',
        task: 'read their site',
        schema: siteAnswer,
        web: true,
        prompt: fill('site', { url })
    };
}
