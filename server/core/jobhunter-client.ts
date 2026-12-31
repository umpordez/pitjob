import { z } from 'zod';
import type { Hunt, HuntInput } from '#shared/hunts.js';
import { BaseClient } from './base-client.js';

const health = z.object({
    build: z.string(),
    database: z.string(),
    running: z.boolean(),
    attached: z.boolean()
});

export type JobhunterHealth = z.infer<typeof health>;

export class JobhunterClient extends BaseClient<JobhunterHealth> {
    protected readonly name = 'jobhunter';
    protected readonly healthShape = health;
    protected readonly downCode = 'hunterDown';

    async start(input: HuntInput): Promise<Hunt> {
        if (!await this.readHealth()) {
            throw this.down('It is not running');
        }
        const { hunt } = await this.post('/hunts', input) as { hunt: Hunt };
        return hunt;
    }

    async stop(id: string): Promise<void> {
        await this.post(`/hunts/${id}/stop`);
    }

    async shutdown(): Promise<void> {
        await this.post('/quit');
    }
}
