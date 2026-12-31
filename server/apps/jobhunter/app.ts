import http from 'node:http';
import type { Express } from 'express';
import type { Knex } from 'knex';
import { z } from 'zod';
import type { JobhunterHealth } from '#core/apps/jobhunter.js';
import { currentBuild } from '#core/system/build.js';
import { lockJobhunter } from '#core/system/db.js';
import { HttpError } from '#core/errors.js';
import { HuntModel } from '#core/models/hunts.js';
import { JobModel } from '#core/models/jobs.js';
import { ProfileModel } from '#core/models/profile.js';
import { SettingsModel } from '#core/models/settings.js';
import { HttpApp, idOf, listen } from '../shared/http-app.js';
import { Hunter } from './hunter.js';

const SHUTDOWN_AFTER_IDLE = 2 * 60 * 1000;

const huntInput = z.object({
    sources: z.boolean(), web: z.boolean(), score: z.boolean()
});

export class JobhunterApp extends HttpApp {
    protected readonly name = 'jobhunter';
    protected readonly about = 'Runs the searches. The site, the terminal '
        + 'and the AI apps ask it to start and stop them.';
    private readonly hunter: Hunter;
    private readonly settings: SettingsModel;
    private readonly build = currentBuild();
    private readonly server = http.createServer();
    private askedAt = Date.now();
    private isShuttingDown = false;

    constructor(
        private readonly db: Knex, private readonly isAttached = false
    ) {
        super();
        this.hunter = new Hunter(db);
        this.settings = new SettingsModel(db);
    }

    protected addRoutes(app: Express): void {
        app.get('/health', async (_req, res) => {
            res.json({ ok: true, ...await this.health() });
        });

        app.post('/hunts', async (req, res) => {
            const hunt = await this.hunter.start(huntInput.parse(req.body));
            res.status(201).json({ ok: true, hunt });
        });

        app.post('/hunts/:id/stop', (req, res) => {
            this.hunter.stop(idOf(req));
            res.json({ ok: true });
        });

        app.post('/quit', (_req, res) => {
            if (!this.isAttached) {
                throw new HttpError(
                    'forbidden', 403, 'It was started on its own'
                );
            }
            if (this.hunter.running) {
                throw new HttpError('busy', 409, 'A search is running');
            }
            res.json({ ok: true });
            void this.shutdown();
        });
    }

    async start(port: number): Promise<void> {
        process.on('SIGINT', () => void this.shutdown());
        process.on('SIGTERM', () => void this.shutdown());
        await new HuntModel(this.db).closeStale();
        this.server.on('request', this.toExpress());
        this.server.on('request', () => {
            this.askedAt = Date.now();
        });
        await listen(this.server, port);
        if (this.isAttached) {
            setInterval(() => this.shutdownIfIdle(), SHUTDOWN_AFTER_IDLE / 4);
        }
        const { known } = await new ProfileModel(this.db).get();
        await new JobModel(this.db).fillFacts(known);
        this.hunter.watch();
    }

    private async health(): Promise<JobhunterHealth> {
        return {
            build: this.build,
            database: (await this.settings.get()).id,
            running: this.hunter.running,
            attached: this.isAttached
        };
    }

    private shutdownIfIdle(): void {
        const idleFor = Date.now() - this.askedAt;
        if (!this.hunter.running && idleFor > SHUTDOWN_AFTER_IDLE) {
            void this.shutdown();
        }
    }

    private async shutdown(): Promise<void> {
        if (this.isShuttingDown) {
            process.exit(1);
        }
        this.isShuttingDown = true;
        this.server.close();
        await this.hunter.close();
        process.exit(0);
    }
}

export async function startJobhunter({ db, url, port, attached }: {
    db: Knex;
    url: string | undefined;
    port: number;
    attached: boolean;
}): Promise<void> {
    const place = await lockJobhunter(url, err => {
        console.error('[jobhunter] lost the database', err);
        process.exit(1);
    });
    if (!place) {
        throw new Error('There is already a jobhunter for this database. '
            + 'If it is on another port, set JOBHUNTER_HTTP_PORT to it.');
    }
    await new JobhunterApp(db, attached).start(port);
}
