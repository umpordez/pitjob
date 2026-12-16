import http from 'node:http';
import type { Express } from 'express';
import type { Knex } from 'knex';
import { z } from 'zod';
import { currentBuild } from '../../core/build.js';
import { takePlace } from '../../core/db.js';
import { HttpError } from '../../core/errors.js';
import type { Health } from '../../core/jobhunter.js';
import { HuntModel } from '../../core/models/hunts.js';
import { JobModel } from '../../core/models/jobs.js';
import { ProfileModel } from '../../core/models/profile.js';
import { SettingsModel } from '../../core/models/settings.js';
import { handleError, listen, makeApp, notFound } from '../shared/http.js';
import { Hunter } from './hunter.js';

// Without the site asking for this long, it was closed.
const ALONE = 2 * 60 * 1000;

const params = z.object({ id: z.uuid() });

const huntInput = z.object({
    sources: z.boolean(), web: z.boolean(), score: z.boolean()
});

/**
 * The searches, behind a small HTTP API that only the other apps call:
 * see core/jobhunter.ts. What a search finds and says goes to the
 * database, and whoever wants it reads it there.
 */
export function makeJobhunter(db: Knex, { hunter, quit }: {
    hunter: Hunter;
    /** Only when the site started it: the others are not its to stop. */
    quit?: () => void;
}): Express {
    const app = makeApp();
    const settings = new SettingsModel(db);
    const build = currentBuild();

    app.get('/health', async (_req, res) => {
        const health: Health = {
            build,
            database: (await settings.get()).id,
            running: hunter.running,
            attached: !!quit
        };
        res.json({ ok: true, ...health });
    });

    app.post('/hunts', async (req, res) => {
        const { hunt } = await hunter.start(huntInput.parse(req.body));
        res.status(201).json({ ok: true, hunt });
    });

    app.post('/hunts/:id/stop', (req, res) => {
        hunter.stop(params.parse(req.params).id);
        res.json({ ok: true });
    });

    app.post('/quit', (_req, res) => {
        if (!quit) {
            throw new HttpError('forbidden', 403);
        }
        if (hunter.running) {
            throw new HttpError('busy', 409);
        }
        res.json({ ok: true });
        quit();
    });

    app.use(notFound);
    app.use(handleError('jobhunter'));
    return app;
}

/** `attached`: started by the site, it leaves when the site does. */
export async function startJobhunter({ db, url, port, attached }: {
    db: Knex;
    url: string | undefined;
    port: number;
    attached: boolean;
}): Promise<void> {
    const place = await takePlace(url, err => {
        console.error('[jobhunter] lost the database', err);
        process.exit(1);
    });
    if (!place) {
        throw new Error('There is already a jobhunter for this database. '
            + 'If it is on another port, set JOBHUNTER_HTTP_PORT to it.');
    }

    const hunter = new Hunter(db);
    let isLeaving = false;
    const leave = async () => {
        // Asked twice, it does not wait.
        if (isLeaving) {
            process.exit(1);
        }
        isLeaving = true;
        server.close();
        await hunter.close();
        process.exit(0);
    };
    process.on('SIGINT', leave);
    process.on('SIGTERM', leave);

    const app = makeJobhunter(db, {
        hunter, quit: attached ? () => void leave() : undefined
    });
    const server = http.createServer(app);
    // What the one before left in the middle.
    await new HuntModel(db).closeStale();
    let asked = Date.now();
    server.on('request', () => {
        asked = Date.now();
    });
    await listen(server, port);

    if (attached) {
        setInterval(() => {
            if (!hunter.running && Date.now() - asked > ALONE) {
                void leave();
            }
        }, ALONE / 4);
    }

    // A new version can read more from a posting than the one before.
    const { known } = await new ProfileModel(db).get();
    await new JobModel(db).fillFacts(known);
    hunter.watch();
}
