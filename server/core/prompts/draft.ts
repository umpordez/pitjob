import { z } from 'zod';
import type { Answer } from '../../shared/answers.js';
import type { AiEvent } from '../../shared/audit.js';
import type { About, Interview } from '../../shared/company.js';
import type { DraftInput, Job } from '../../shared/jobs.js';
import type { Locale } from '../../shared/locales.js';
import type { Profile } from '../../shared/profile.js';
import { fill } from './fill.js';
import { interviewValues, listOf, nameOf, type Asks } from './parts.js';

const draftAnswer = z.object({
    points: z.array(z.string()),
    text: z.string(),
    missing: z.array(z.string())
});

const EVENTS: Record<DraftInput['kind'], AiEvent> = {
    cover: 'CoverLetterDraft',
    why: 'WhyCompanyDraft',
    about: 'AboutYouDraft',
    experience: 'ExperienceDraft',
    pitch: 'PitchDraft',
    message: 'MessageDraft',
    resume: 'ResumeDraft',
    prep: 'InterviewPrepDraft',
    answer: 'FormAnswerDraft'
};

const OWN_QUESTION: DraftInput['kind'][] = ['answer', 'message'];

export function draftPrompt(
    profile: Profile, job: Job, { kind, question }: DraftInput,
    answers: Answer[], about: About | null, interview: Interview | null,
    locale: Locale
): Asks<typeof draftAnswer> {
    const values = interviewValues(
        profile, job, answers, about, interview, locale
    );
    const event = EVENTS[kind];
    const task = `draft ${kind}, ${nameOf(job)}`;
    if (kind === 'prep') {
        return {
            event, task, schema: draftAnswer,
            prompt: fill('draft/prep', values)
        };
    }
    return {
        event,
        task,
        schema: draftAnswer,
        prompt: fill('draft/index', {
            ...values,
            voice: profile.voice || 'plain and direct',
            known: !!values.company || job.hirer === 'agency',
            angles: kind === 'answer' ? listOf(job.angles) : '',
            wish: OWN_QUESTION.includes(kind) ? '' : question,
            agency: job.hirer === 'agency',
            guessed: job.client?.how === 'found',
            task: fill(`draft/${kind}`, { question }),
            how_many: kind === 'experience' ? 'three to five' : 'two to four'
        })
    };
}
