/** One thing an AI app can do here, for the person to see. */
export interface McpTool {
    name: string;
    /** It changes something; the others only read. */
    changes: boolean;
}

/** How the person's own AI app gets to pitjob, shown in Settings. */
export interface McpInfo {
    /** Where `pitjob mcp --http` listens. */
    port: number;
    /** It is running now, on this database. */
    up: boolean;
    /** Each has a text under `mcp.tools` in i18n. */
    tools: McpTool[];
}
