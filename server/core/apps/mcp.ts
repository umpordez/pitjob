import { z } from 'zod';
import { LocalApp } from './base-local-app.js';

const health = z.object({ database: z.string() });

export class McpApp extends LocalApp<z.infer<typeof health>> {
    protected readonly name = 'mcp';
    protected readonly healthShape = health;
    protected readonly downCode = 'unreachable';
    protected override readonly timeout = 1500;
}
