import type { Knex } from 'knex';
import { z } from 'zod';
import { TRAINING_PARTS } from '#shared/sayk.js';
import { Work } from '#core/jobs/work.js';
import { interviewFileName } from '#core/sayk/interview.js';
import { trainingFileName } from '#core/sayk/training.js';
import { id, command, type Command } from './command.js';

const HOW_TO_GIVE_FILE = 'It is plain JSON text, not a binary: save it whole and '
    + 'without a change as a file ending in .json, with nothing else in it, '
    + 'and attach it. If you cannot attach a file, write the JSON in one '
    + 'code block: the person copies it. In SayK, on the phone, they open '
    + 'the file or paste the text in Import practice.';

export const trainingInput = z.object({
    want: z.string().trim().max(2000).default('')
        .describe('what to practice, in the words of the person'),
    text: z.string().trim().max(30_000).default('')
        .describe('a text to turn into practice: an answer, a letter'),
    job_id: z.uuid().nullable().default(null)
        .describe('of a job, when the practice is for it'),
    parts: z.array(z.enum(TRAINING_PARTS)).min(1).default([...TRAINING_PARTS])
}).refine(({ want, text, job_id }) => want || text || job_id, {
    path: ['want'], message: 'Say what to practice, or give a text or a job'
});

export function saykCommands(db: Knex): Command[] {
    const work = new Work(db);

    return [
        command({
            name: 'practice_pack',
            about: 'The interview of one job, made to be practiced out '
                + 'loud in English in SayK, an app on the phone: the '
                + 'stages of the hiring process, the questions this '
                + 'posting makes likely, each with a hint, a sample '
                + 'answer from the cases of the person and its key '
                + 'phrases, what to ask them, where they will press, '
                + 'and words and sentences to train, how they introduce '
                + 'themselves included. Gives the `pack`, '
                + 'made by the AI of pitjob the first time (about a '
                + 'minute) and kept, the name of its `file`, and the '
                + '`report` of how the '
                + 'practice went, null until practice_report reads one. '
                + '`refresh` makes another pack, and the report goes. '
                + 'Then, in this same answer, give the person the '
                + `\`pack\`. ${HOW_TO_GIVE_FILE} The file is also in the Apply `
                + 'tab of the job, in pitjob.',
            changes: true,
            gives: 'pack',
            input: z.object({ id, refresh: z.boolean().default(false) }),
            async run({ id: one, refresh }, signal) {
                const practice = await work.practice(one, refresh, signal);
                return { file: interviewFileName(practice.pack), ...practice };
            }
        }),
        command({
            name: 'practice_set',
            about: 'Things to train out loud in English in SayK, an app '
                + 'on the phone, about anything: `questions` with sample '
                + 'answers, `words` with meaning and example, `phrases` '
                + '(also how the person introduces themselves), `sprint` '
                + 'lines, `mistakes` to stop making and `sounds`. Made by the AI of pitjob '
                + '(about a minute) from what the person wants, from a '
                + 'text such as an answer you wrote together, or from a '
                + 'job. Gives the name of a `file` and the `set`, which '
                + 'pitjob does not keep: give it to the person. '
                + `${HOW_TO_GIVE_FILE} For the whole interview of one job, `
                + 'practice_pack.',
            gives: 'set',
            input: trainingInput,
            detail: ({ want }) => want.slice(0, 80),
            async run(input, signal) {
                const training = await work.makeTraining(input, signal);
                return { file: trainingFileName(training), set: training };
            }
        }),
        command({
            name: 'practice_request',
            about: 'The same things to train in SayK as practice_set, for '
                + 'you to write instead of the AI of pitjob: free, and it '
                + 'works when pitjob has no AI. Gives the `request`: who '
                + 'the person is, their saved answers, the job or the text, '
                + 'the rules and the JSON shape. Follow it, and give the '
                + `person the JSON. ${HOW_TO_GIVE_FILE}`,
            input: trainingInput,
            detail: ({ want }) => want.slice(0, 80),
            run: async input =>
                ({ request: await work.practiceRequest(input) })
        }),
        command({
            name: 'practice_report',
            about: 'Reads an export of SayK (the JSON text the person '
                + 'shares from its Settings) and keeps how the practice '
                + 'of one job went: per question of its pack, how many '
                + '`tries`, the `best` score (0 to 100) and the `last` '
                + 'time, the ids that were `never` practiced, and '
                + 'whether each of `press`, `ask` and `phrases` was '
                + 'tried. Of a long export, the `attempts` whose '
                + '`item_id` starts with "pack:" and the id of the job '
                + 'are enough. For '
                + '"what should I practice today?": what was never '
                + 'tried first, then the lowest scores. The job needs a '
                + 'pack: practice_pack makes it. Once read, read_jobs '
                + 'has the report too.',
            changes: true,
            input: z.object({ id, export: z.string().min(2) }),
            run: async ({ id: one, export: exported }) =>
                (await work.savePracticeReport(one, exported)).report
        })
    ];
}
