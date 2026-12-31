import type { Knex } from 'knex';
import { prettifyError, ZodError } from 'zod';
import type { ErrorCode } from '#shared/errors.js';
import type { JobhunterClient } from '#core/jobhunter-client.js';
import { HttpError } from '#core/errors.js';
import { errorText } from '#core/util.js';
import { schemaOf } from '../index.js';
import type { Command } from './command.js';
import { jobCommands } from './jobs.js';
import { saykCommands } from './sayk.js';
import { profileCommands } from './profile.js';
import { searchCommands } from './search.js';

export type { Command };
export { jobForAi } from './jobs.js';
export { trainingInput } from './sayk.js';

export const inputSchemaOf = ({ input }: Command): object => schemaOf(input, 'input');

const NEXT: Partial<Record<ErrorCode, string>> = {
    notFound: 'Ids come from find_jobs, never from memory: call it first',
    invalid: 'The input does not have the shape this tool takes',
    noAi: 'pitjob has no AI set up: the person picks one in its Settings. '
        + 'A text you write yourself can be kept with save_draft, '
        + 'and practice_request is for a practice you write',
    aiFailed: 'The AI of pitjob did not answer well. Try once more, or do '
        + 'without it',
    busy: 'A search is already running: last_hunts says how it goes',
    hunterDown: 'The app that searches is not up. The person runs "pitjob '
        + 'doctor" to see what is in the way',
    noProfile: 'pitjob does not know who is looking yet: the person opens '
        + 'pitjob and gives it their resume, or tells you their job titles '
        + 'and skills for change_profile',
    unreachable: 'The page could not be read. Ask the person for the text '
        + 'of the posting'
};

export function failure(err: unknown): string {
    if (err instanceof ZodError) {
        return `invalid: ${prettifyError(err)}\n${NEXT.invalid}`;
    }
    if (err instanceof HttpError) {
        const detail = err.detail.replace(/\.$/, '');
        return [`${err.code}:`, detail && `${detail}.`, NEXT[err.code]]
            .filter(Boolean).join(' ');
    }
    return `internal: ${errorText(err)}`;
}

export const makeCommands = (
    db: Knex, hunter: Pick<JobhunterClient, 'start'>
): Command[] => [
    ...jobCommands(db),
    ...saykCommands(db),
    ...searchCommands(db, hunter),
    ...profileCommands(db)
];
