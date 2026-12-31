import { z } from 'zod';
import { BaseClient } from './base-client.js';

const health = z.object({ database: z.string() });

export class McpClient extends BaseClient<z.infer<typeof health>> {
    protected readonly name = 'mcp';
    protected readonly healthShape = health;
    protected readonly downCode = 'unreachable';
    protected override readonly timeout = 1500;
}
