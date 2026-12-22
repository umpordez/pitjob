import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { ROOT } from './root.js';

const file = path.join(ROOT, '.env');
if (fs.existsSync(file)) {
    process.loadEnvFile(file);
}

const text = z.string().trim().optional();

const variables = z.object({
    PITJOB_DATABASE_URL: text,
    API_HTTP_PORT: text,
    JOBHUNTER_HTTP_PORT: text,
    MCP_HTTP_PORT: text,
    PITJOB_NO_UPDATE_CHECK: text,
    NO_UPDATE_NOTIFIER: text,
    CI: text,
    DEBUG: text
}).parse(process.env);

export const env = {
    database: variables.PITJOB_DATABASE_URL || undefined,
    apiPort: variables.API_HTTP_PORT || '5858',
    jobhunterPort: variables.JOBHUNTER_HTTP_PORT || '5859',
    mcpPort: variables.MCP_HTTP_PORT || '5860',
    noUpdateCheck: !!(
        variables.PITJOB_NO_UPDATE_CHECK || variables.NO_UPDATE_NOTIFIER
        || variables.CI
    ),
    debug: !!variables.DEBUG
};
