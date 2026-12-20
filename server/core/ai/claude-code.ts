import { execFile, spawn } from 'node:child_process';
import os from 'node:os';
import { z } from 'zod';
import { HttpError } from '../errors.js';
import { readJson, schemaText, type Ai, type Question } from './types.js';

// A search that opens many pages takes minutes.
const TIMEOUT = 20 * 60 * 1000;

const result = z.object({
    is_error: z.boolean().optional(),
    result: z.string().optional(),
    structured_output: z.unknown().optional()
});

/** Whether the `claude` command is on this computer. */
export function hasClaudeCode(): Promise<boolean> {
    return new Promise(resolve => {
        execFile('claude', ['--version'], { timeout: 10_000 }, err => {
            resolve(!err);
        });
    });
}

function run(
    args: string[], prompt: string, signal?: AbortSignal
): Promise<string> {
    return new Promise((resolve, reject) => {
        const child = spawn('claude', args, {
            // An empty folder: no project instructions get in.
            cwd: os.tmpdir(),
            signal: AbortSignal.any([
                AbortSignal.timeout(TIMEOUT),
                ...signal ? [signal] : []
            ])
        });
        let out = '';
        let err = '';
        // As text: a letter with an accent can come split in two chunks.
        child.stdout.setEncoding('utf8');
        child.stderr.setEncoding('utf8');
        child.stdout.on('data', chunk => {
            out += chunk;
        });
        child.stderr.on('data', chunk => {
            err += chunk;
        });
        child.on('error', reject);
        child.on('close', code => {
            if (code === 0 || out) {
                resolve(out);
            } else {
                reject(new Error(err.trim() || `claude exited with ${code}`));
            }
        });
        child.stdin.end(prompt);
    });
}

/**
 * The `claude` command of this computer, with whatever account it is
 * signed in to: no key to manage.
 */
export function claudeCode(model: string): Ai {
    return {
        name: 'Claude Code',
        canSearch: true,
        async ask<T>({ prompt, schema, web, effort, signal }: Question<T>) {
            const tools = web ? 'WebSearch,WebFetch' : '';
            const args = [
                '-p',
                '--output-format', 'json',
                '--json-schema', schemaText(schema),
                '--no-session-persistence',
                ...model ? ['--model', model] : [],
                ...effort ? ['--effort', effort] : [],
                ...web ? ['--allowedTools', tools] : [],
                // Last: it takes a list, and the prompt goes by stdin.
                '--tools', tools
            ];

            let out: string;
            try {
                out = await run(args, prompt, signal);
            } catch (err) {
                signal?.throwIfAborted();
                console.error('[ai] claude failed', err);
                throw new HttpError('aiFailed', 502, (err as Error).message);
            }

            let data: unknown;
            try {
                data = JSON.parse(out);
            } catch (err) {
                // Cut in the middle, or a warning where the answer goes.
                console.error('[ai] claude did not answer in JSON', err);
            }
            const answer = result.safeParse(data);
            if (!answer.success || answer.data.is_error) {
                const why = answer.data?.result ?? out.slice(0, 500);
                console.error('[ai] claude answered with an error', why);
                throw new HttpError('aiFailed', 502, why);
            }
            const structured = schema.safeParse(answer.data.structured_output);
            return structured.success
                ? structured.data
                : readJson(answer.data.result ?? '', schema);
        }
    };
}
