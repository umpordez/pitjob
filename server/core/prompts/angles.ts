import { z } from 'zod';
import type { About } from '../../shared/company.js';
import type { Job } from '../../shared/jobs.js';
import type { Locale } from '../../shared/locales.js';
import type { Profile } from '../../shared/profile.js';
import { fill } from './fill.js';
import {
    companyText, languageOf, nameOf, postingText, profileValues, type Asks
} from './parts.js';

const anglesAnswer = z.object({
    angles: z.array(z.object({ asked: z.string(), say: z.string() }))
});

export function anglesPrompt(
    profile: Profile, job: Job, found: About, locale: Locale
): Asks<typeof anglesAnswer> {
    return {
        event: 'CompanyAngles',
        task: `angles, ${nameOf(job)}`,
        schema: anglesAnswer,
        prompt: fill('angles', {
            ...profileValues(profile, true),
            posting: postingText(job, 8000),
            company: companyText(found),
            language: languageOf(locale)
        })
    };
}
