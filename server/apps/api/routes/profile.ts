import { Router } from 'express';
import type { Knex } from 'knex';
import { z } from 'zod';
import {
    REVIEWERS,
    REWRITES,
    type Report,
    type Reviewer
} from '../../../../shared/review.js';
import type { Profile } from '../../../../shared/profile.js';
import { findTells } from '../../../../shared/tells.js';
import { aiFor, canSearch, type Ai } from '../../../core/ai/index.js';
import { HttpError } from '../../../core/errors.js';
import { addedFacts, locate } from '../../../core/guard.js';
import { JobModel } from '../../../core/models/jobs.js';
import { ProfileModel } from '../../../core/models/profile.js';
import { SettingsModel } from '../../../core/models/settings.js';
import { isLinkedIn, readSite } from '../../../core/page.js';
import {
    guessAnswer,
    guessPrompt,
    reviewAnswer,
    reviewPrompt,
    rewriteAnswer,
    rewritePrompt,
    siteAnswer,
    sitePrompt
} from '../../../core/prompts.js';
import { errorText } from '../../../core/util.js';

const words = z.array(z.string().trim().min(1).max(80)).max(40)
    .transform(list => [...new Set(list)]);

const profileInput = z.object({
    name: z.string().trim().max(200),
    headline: z.string().trim().max(200),
    location: z.string().trim().max(200),
    resume: z.string().max(60_000),
    wants: z.string().max(5000),
    avoid: z.string().max(5000),
    voice: z.string().max(5000),
    titles: words,
    skills: words,
    terms: words,
    cases: z.array(z.object({
        area: z.string().trim().max(60),
        title: z.string().trim().min(1).max(200),
        text: z.string().trim().max(3000)
    })).max(60)
});

const resume = z.string().trim().min(50).max(60_000);
const guessInput = z.object({ resume });
// People type an address without the start.
const siteInput = z.object({
    url: z.string().trim().min(4).max(500)
        .transform(url => /^https?:\/\//i.test(url) ? url : `https://${url}`)
        .pipe(z.url({ protocol: /^https?$/ }))
});
const rewriteInput = z.object({ resume, mode: z.enum(REWRITES) });

const MAX_FINDINGS = 12;

/** One reviewer reads the resume. Its failure does not stop the others. */
async function review(
    ai: Ai, reviewer: Reviewer, profile: Profile, text: string
): Promise<Report> {
    try {
        const { score, summary, findings } = await ai.ask({
            prompt: reviewPrompt(reviewer, profile, text, findTells(text)),
            schema: reviewAnswer
        });
        return {
            reviewer,
            summary,
            score: Math.max(0, Math.min(100, Math.round(score))),
            // A quote that is not in the text is a finding about
            // another resume, and it cannot be replaced either.
            findings: findings.flatMap(finding => {
                const quote = finding.quote && locate(text, finding.quote);
                return quote === null ? [] : [{ ...finding, quote }];
            }).slice(0, MAX_FINDINGS),
            error: ''
        };
    } catch (err) {
        console.error(`[review] ${reviewer} failed`, err);
        return {
            reviewer, score: null, summary: '', findings: [],
            error: errorText(err)
        };
    }
}

/** Mounted on /api/profile. */
export function profileRoutes(db: Knex): Router {
    const router = Router();
    const profiles = new ProfileModel(db);
    const settings = new SettingsModel(db);

    router.get('/', async (_req, res) => {
        res.json({ ok: true, profile: await profiles.get() });
    });

    router.patch('/', async (req, res) => {
        const changes = profileInput.partial().parse(req.body);
        const profile = await profiles.update(changes);
        // What they know changed, so how much each job looks like
        // them did too.
        const jobs = new JobModel(db);
        await jobs.rematch(profile.known);
        if (changes.location !== undefined) {
            await jobs.reheat();
        }
        res.json({ ok: true, profile });
    });

    // Titles, skills and search words out of the resume. Nothing is
    // saved: the person looks at it first.
    router.post('/guess', async (req, res) => {
        const { resume } = guessInput.parse(req.body);
        const guess = await aiFor(await settings.get()).ask({
            prompt: guessPrompt(resume), schema: guessAnswer
        });
        res.json({ ok: true, guess });
    });

    // A resume on the web: the text, or the file when it is a PDF, which
    // the browser reads like one picked from the computer.
    router.post('/from-url', async (req, res) => {
        const { url } = siteInput.parse(req.body);
        if (isLinkedIn(url)) {
            throw new HttpError('linkedIn', 422);
        }
        const site = await readSite(url);
        const stored = await settings.get();
        if (!site.text && !site.pdf && canSearch(stored)) {
            site.text = (await aiFor(stored).ask({
                prompt: sitePrompt(url), schema: siteAnswer, web: true
            })).text.trim();
        }
        if (!site.text && !site.pdf) {
            throw new HttpError('noText', 422, `${url} has no text`);
        }
        res.json({ ok: true, site });
    });

    // Three readers at once, each with its own eye.
    router.post('/review', async (req, res) => {
        const { resume: text } = guessInput.parse(req.body);
        const ai = aiFor(await settings.get());
        const profile = await profiles.get();
        const reports = await Promise.all(
            REVIEWERS.map(reviewer => review(ai, reviewer, profile, text))
        );
        res.json({ ok: true, review: { reports } });
    });

    router.post('/rewrite', async (req, res) => {
        const { resume: text, mode } = rewriteInput.parse(req.body);
        const answer = await aiFor(await settings.get()).ask({
            prompt: rewritePrompt(mode, text), schema: rewriteAnswer
        });
        // Asked not to bring in facts, and checked: what is new in
        // the text is shown to the person, who knows if it is true.
        res.json({
            ok: true,
            text: answer.text,
            added: addedFacts(text, answer.text)
        });
    });

    return router;
}
