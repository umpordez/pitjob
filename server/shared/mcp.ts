export interface McpTool {
    name: string;
    changes: boolean;
}

export interface McpInfo {
    command: string;
    args: string[];
    port: number;
    up: boolean;
    tools: McpTool[];
}

const PLAIN = /^[\w@%+=:,./-]+$/;

export function asLine(words: string[]): string {
    return words.map(word => PLAIN.test(word)
        ? word
        : `'${word.replaceAll("'", "'\\''")}'`).join(' ');
}

export function asConfig(command: string, args: string[]): string {
    return JSON.stringify(
        { mcpServers: { pitjob: { command, args } } }, null, 2
    );
}
