import { Router } from 'express';
import type { Knex } from 'knex';
import type { McpInfo } from '#shared/mcp.js';
import { readConfig } from '#core/system/config.js';
import { env } from '#core/system/env.js';
import type { Jobhunter } from '#core/apps/jobhunter.js';
import { McpApp } from '#core/apps/mcp.js';
import { mcpCommand } from '#core/system/mcp.js';
import { SettingsModel } from '#core/models/settings.js';
import { makeTools } from '#core/tools.js';

export function mcpRoutes(
    db: Knex, jobhunter: Jobhunter, url?: string
): Router {
    const router = Router();
    const settings = new SettingsModel(db);
    const tools = makeTools(db, jobhunter)
        .map(({ name, changes }) => ({ name, changes }));
    const port = Number(env.mcpPort);

    router.get('/', async (_req, res) => {
        const { id } = await settings.get();
        const mcp: McpInfo = {
            ...mcpCommand(url === readConfig().db ? undefined : url),
            port, up: await new McpApp(port, id).isUp(), tools
        };
        res.json({ ok: true, mcp });
    });

    return router;
}
