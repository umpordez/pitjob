import { z } from 'zod';
import type { Job } from '../../shared/jobs.js';
import { fill } from './fill.js';
import { sealed, type Asks } from './parts.js';

const originalsAnswer = z.object({
    found: z.array(z.object({ number: z.number(), url: z.string() }))
});
export function originalsPrompt(
    jobs: Pick<Job, 'title' | 'company'>[]
): Asks<typeof originalsAnswer> {
    return {
        event: 'OriginalsSearch',
        task: `originals of ${jobs.length} jobs`,
        schema: originalsAnswer,
        web: true,
        prompt: fill('originals', {
            jobs: sealed(jobs.map(({ title, company }, index) =>
                `${index + 1}. ${company}: ${title}`).join('\n'))
        })
    };
}
