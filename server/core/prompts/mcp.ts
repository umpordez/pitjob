import { fill } from './fill.js';

export const mcpGuide = (): string => fill('mcp/guide');

export interface Starter {
    name: string;
    about: string;
    takes: Record<string, string>;
    text(given: Record<string, string>): string;
}

const JOB = { id: 'The id of the job, as find_jobs gives it' };

export const STARTERS: Starter[] = [
    {
        name: 'apply_today',
        about: 'What to apply to today, the best first',
        takes: {},
        text: () => fill('mcp/apply-today')
    },
    {
        name: 'prepare_interview',
        about: 'Get ready for the interview of one job',
        takes: JOB,
        text: given => fill('mcp/prepare-interview', given)
    },
    {
        name: 'practice_today',
        about: 'What to practice today for the interview of one job',
        takes: JOB,
        text: given => fill('mcp/practice-today', given)
    },
    {
        name: 'improve_resume',
        about: 'Go over the resume and fix what is weak',
        takes: {},
        text: () => fill('mcp/improve-resume')
    }
];
