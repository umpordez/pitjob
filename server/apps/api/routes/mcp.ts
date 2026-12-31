import { Router } from 'express';
import type { Knex } from 'knex';
import type { McpInfo } from '#shared/mcp.js';
import { readConfig } from '#core/config.js';
import { env } from '#core/env.js';
import type { JobhunterClient } from '#core/jobhunter-client.js';
import { McpClient } from '#core/mcp-client.js';
import { mcpCommand } from '#core/mcp-command.js';
import { SettingsModel } from '#core/models/settings.js';
import { makeCommands } from '#core/ai/commands/index.js';

export function mcpRoutes(
    db: Knex, jobhunter: JobhunterClient, url?: string
): Router {
    const router = Router();
    const settings = new SettingsModel(db);
    const tools = makeCommands(db, jobhunter)
        .map(({ name, changes }) => ({ name, changes }));
    const port = Number(env.mcpPort);

    router.get('/', async (_req, res) => {
        const { id } = await settings.get();
        const mcp: McpInfo = {
            ...mcpCommand(url === readConfig().db ? undefined : url),
            port, up: await new McpClient(port, id).isUp(), tools
        };
        res.json({ ok: true, mcp });
    });

    return router;
}
