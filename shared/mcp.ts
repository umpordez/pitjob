export interface McpTool {
    name: string;
    changes: boolean;
}

export interface McpInfo {
    port: number;
    up: boolean;
    tools: McpTool[];
}
