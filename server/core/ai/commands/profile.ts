import type { Knex } from 'knex';
import { z } from 'zod';
import type { Profile } from '#shared/profile.js';
import { HttpError } from '#core/errors.js';
import { Work } from '#core/jobs/work.js';
import { AnswerModel } from '#core/models/answers.js';
import { profileInput, ProfileModel } from '#core/models/profile.js';
import { command, type Command } from './command.js';

function toShownProfile(profile: Profile) {
    const {
        name, headline, location, resume, wants, avoid, voice, video,
        titles, skills, terms, cases
    } = profile;
    return {
        name, headline, location, resume, wants, avoid, voice, video,
        titles, skills, terms, cases
    };
}

export function profileCommands(db: Knex): Command[] {
    const answers = new AnswerModel(db);
    const profiles = new ProfileModel(db);
    const work = new Work(db);

    return [
        command({
            name: 'read_answers',
            about: 'The bank of answers: what application forms ask '
                + '(notice period, level of English, pay) and how this '
                + 'person answers, in their words. Read it before '
                + 'writing an answer or a text for them: when the '
                + 'question is one of these, their answer is the answer.',
            input: z.object({}),
            run: async () => (await answers.list())
                .map(({ id: one, question, answer }) =>
                    ({ id: one, question, answer }))
        }),
        command({
            name: 'save_answer',
            about: 'Keeps the answer to a form question in the bank of '
                + 'answers, in the words of the person, for the next '
                + 'forms. Gives the answer as kept.',
            changes: true,
            adds: true,
            input: z.object({
                question: z.string().min(3).max(1000),
                answer: z.string().min(1).max(5000)
            }),
            detail: input => input.question.slice(0, 60),
            run: input => answers.create(input)
        }),
        command({
            name: 'read_profile',
            about: 'Who is looking and for what: name, headline, where '
                + 'they live, the whole `resume` as text, the link of a '
                + '`video` where they introduce themselves, what a good job '
                + 'looks like (`wants`), what rules one out (`avoid`), '
                + 'how they write (`voice`), the job `titles` and '
                + '`skills` the searches use, extra search `terms`, and '
                + '`cases`: things they have done, each with its area, '
                + 'title and text. Read it before writing for them or '
                + 'changing it.',
            input: z.object({}),
            run: async () => toShownProfile(await profiles.get())
        }),
        command({
            name: 'change_profile',
            about: 'Changes the profile: any of the fields read_profile '
                + 'gives. A field given takes the place of what was '
                + 'there, whole, so read_profile first, and send a list '
                + '(`titles`, `skills`, `terms`, `cases`) or the `resume` '
                + 'complete, never only the new part. Only what the '
                + 'person asked to change, and only facts they gave: the '
                + 'resume and the cases go to companies. Gives the names '
                + 'of the fields that `changed`. To add one case, '
                + 'add_case is simpler.',
            changes: true,
            input: profileInput.partial(),
            detail: input => Object.keys(input).join(', '),
            async run(changes) {
                const fields = Object.keys(changes) as (keyof typeof changes)[];
                if (!fields.length) {
                    throw new HttpError('invalid', 400,
                        'Name at least one field to change');
                }
                const before = await profiles.get();
                const after = await work.changeProfile(changes);
                return {
                    changed: fields.filter(field => JSON.stringify(
                        before[field]
                    ) !== JSON.stringify(after[field]))
                };
            }
        }),
        command({
            name: 'add_case',
            about: 'Adds to the profile something the person says they '
                + 'have done, for the next letters to use: the area '
                + '("Payments"), a short title, and what it was, with '
                + 'what, and what came of it. Only what they said. Gives '
                + 'how many cases there are now.',
            changes: true,
            adds: true,
            input: z.object({
                area: z.string().max(60),
                title: z.string().min(1).max(200),
                text: z.string().min(1).max(3000)
            }),
            detail: input => input.title,
            async run(input) {
                const { cases } = await profiles.get();
                const profile = await work.changeProfile({
                    cases: [...cases, input]
                });
                return { cases: profile.cases.length };
            }
        })
    ];
}
