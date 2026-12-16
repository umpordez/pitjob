import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { ROOT } from './root.js';

// Every setting that does not live in the database, with its name in
// .env.sample. What the shell already has wins over the file.
const file = path.join(ROOT, '.env');
if (fs.existsSync(file)) {
    process.loadEnvFile(file);
}

// `NAME=` in the file is the same as not having it.
const text = z.string().trim().optional();

const variables = z.object({
    PITJOB_DATABASE_URL: text,
    API_HTTP_PORT: text,
    JOBHUNTER_HTTP_PORT: text,
    DEBUG: text
}).parse(process.env);

export const env = {
    database: variables.PITJOB_DATABASE_URL || undefined,
    apiPort: variables.API_HTTP_PORT || '5858',
    jobhunterPort: variables.JOBHUNTER_HTTP_PORT || '5859',
    debug: !!variables.DEBUG
};
