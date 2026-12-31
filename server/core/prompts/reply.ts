import { z } from 'zod';
import type { Locale } from '../../shared/locales.js';
import type { Profile } from '../../shared/profile.js';
import { REPLY_KINDS } from '../../shared/replies.js';
import { fill } from './fill.js';
import {
    languageOf, profileValues, sealed, today, type Asks
} from './parts.js';

const replyAnswer = z.object({
    is_reply: z.boolean(),
    kind: z.enum(REPLY_KINDS),
    company: z.string(),
    title: z.string(),
    summary: z.string(),
    automatic: z.boolean(),
    received_on: z.string(),
    draft: z.string()
});
export function replyPrompt(
    profile: Profile, text: string, locale: Locale
): Asks<typeof replyAnswer> {
    return {
        event: 'ReplyRead',
        task: 'read a reply',
        schema: replyAnswer,
        effort: 'low',
        prompt: fill('reply', {
            ...profileValues(profile, true),
            today: today(),
            message: sealed(text),
            language: languageOf(locale)
        })
    };
}
