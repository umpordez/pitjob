import { Router } from 'express';
import type { Knex } from 'knex';
import type { McpInfo } from '../../../../shared/mcp.js';
import { env } from '../../../core/env.js';
import type { Jobhunter } from '../../../core/jobhunter.js';
import { isMcpUp } from '../../../core/mcp.js';
import { SettingsModel } from '../../../core/models/settings.js';
import { makeTools } from '../../../core/tools.js';

/**
 * Mounted on /api/mcp: what the person's own AI app can do here, for
 * Settings to show. The list is the one the MCP app serves, so the two
 * never differ. It is not MCP itself: that is `pitjob mcp`.
 */
export function mcpRoutes(db: Knex, jobhunter: Jobhunter): Router {
    const router = Router();
    const settings = new SettingsModel(db);
    const tools = makeTools(db, jobhunter)
        .map(({ name, changes }) => ({ name, changes }));
    const port = Number(env.mcpPort);

    router.get('/', async (_req, res) => {
        const { id } = await settings.get();
        const mcp: McpInfo = { port, up: await isMcpUp(port, id), tools };
        res.json({ ok: true, mcp });
    });

    return router;
}
