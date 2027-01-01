import { execFile, spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { z } from 'zod';
import { HttpError } from '#core/errors.js';
import { logStep } from '#core/log.js';
import { errorText } from '#core/util.js';
import { readJson, schemaText, type Question } from '../types.js';
import { AiEngine, tokenCount } from './base-engine.js';

const TIMEOUT = 20 * 60 * 1000;

const modelUsage = z.object({
    inputTokens: tokenCount,
    outputTokens: tokenCount,
    cacheReadInputTokens: tokenCount,
    cacheCreationInputTokens: tokenCount
});

const inputOf = (usage: z.infer<typeof modelUsage>): number =>
    usage.inputTokens + usage.cacheReadInputTokens
        + usage.cacheCreationInputTokens;

const claudeAnswer = z.object({
    is_error: z.boolean().optional(),
    result: z.string().optional(),
    structured_output: z.unknown().optional(),
    modelUsage: z.record(z.string(), modelUsage).catch({})
});

const webStep = z.union([
    z.object({
        name: z.literal('WebSearch'),
        input: z.object({ query: z.string() })
    }).transform(({ input }) => `searches: ${input.query}`),
    z.object({
        name: z.literal('WebFetch'),
        input: z.object({ url: z.string() })
    }).transform(({ input }) => `opens: ${input.url}`)
]);

const claudeEvent = z.object({
    type: z.string(),
    message: z.object({
        content: z.array(z.unknown()).catch([])
    }).optional()
});

export function webStepsOf(event: unknown): string[] {
    const { data } = claudeEvent.safeParse(event);
    return (data?.message?.content ?? [])
        .flatMap(block => webStep.safeParse(block).data ?? []);
}

function parseJson(out: string): unknown {
    try {
        return JSON.parse(out);
    } catch (err) {
        console.error('[ai] claude did not answer in JSON', err);
        return null;
    }
}

function readAnswer<T>(
    data: z.infer<typeof claudeAnswer> | undefined, out: string,
    schema: z.ZodType<T>
): T {
    if (!data || data.is_error) {
        const why = data?.result ?? out.slice(0, 500);
        console.error('[ai] claude answered with an error', why);
        throw new HttpError('aiFailed', 502, why);
    }
    const structured = schema.safeParse(data.structured_output);
    return structured.success
        ? structured.data
        : readJson(data.result ?? '', schema);
}

export function withUsualPlaces(
    env: NodeJS.ProcessEnv = process.env
): NodeJS.ProcessEnv {
    const usual = [
        path.dirname(process.execPath),
        path.join(os.homedir(), '.local/bin'),
        path.join(os.homedir(), '.claude/local'),
        '/opt/homebrew/bin',
        '/usr/local/bin'
    ];
    const has = (env.PATH ?? '').split(path.delimiter).filter(Boolean);
    return {
        ...env,
        PATH: [...has, ...usual.filter(place => !has.includes(place))]
            .join(path.delimiter)
    };
}

export function hasClaudeCode(): Promise<boolean> {
    return new Promise(resolve => {
        execFile('claude', ['--version'], {
            timeout: 10_000, env: withUsualPlaces()
        }, err => {
            resolve(!err);
        });
    });
}

function runClaude(
    args: string[], prompt: string, onWebStep: (step: string) => void,
    signal?: AbortSignal
): Promise<string> {
    return new Promise((resolve, reject) => {
        const child = spawn('claude', args, {
            cwd: os.tmpdir(),
            env: withUsualPlaces(),
            signal: AbortSignal.any([
                AbortSignal.timeout(TIMEOUT),
                ...signal ? [signal] : []
            ])
        });
        let result = '';
        let err = '';
        createInterface({ input: child.stdout }).on('line', line => {
            const event = parseJson(line);
            webStepsOf(event).forEach(onWebStep);
            if (claudeEvent.safeParse(event).data?.type === 'result') {
                result = line;
            }
        });
        child.stderr.setEncoding('utf8');
        child.stderr.on('data', chunk => {
            err += chunk;
        });
        child.on('error', reject);
        child.on('close', code => {
            if (code === 0 || result) {
                resolve(result);
            } else {
                reject(new Error(err.trim() || `claude exited with ${code}`));
            }
        });
        child.stdin.end(prompt);
    });
}

export class ClaudeCode extends AiEngine {
    readonly name = 'Claude Code';
    readonly defaultModel = '';
    readonly canSearch = true;

    async answer<T>(question: Question<T>): Promise<T> {
        return this.run(question, '');
    }

    async search<T>(question: Question<T>): Promise<T> {
        return this.run(
            question, question.searchOnly ? 'WebSearch' : 'WebSearch,WebFetch'
        );
    }

    async models(): Promise<string[]> {
        return ['fable', 'opus', 'sonnet', 'haiku'];
    }

    private argsFor(
        { schema, effort }: Question<unknown>, tools: string
    ): string[] {
        return [
            '-p',
            '--output-format', 'stream-json',
            '--verbose',
            '--json-schema', schemaText(schema),
            '--no-session-persistence',
            ...this.model ? ['--model', this.model] : [],
            ...effort ? ['--effort', effort] : [],
            ...tools ? ['--allowedTools', tools] : [],
            '--tools', tools
        ];
    }

    private async run<T>(question: Question<T>, tools: string): Promise<T> {
        return this.logged(question, async () => {
            const out = await this.outputOf(question, tools);
            const { data } = claudeAnswer.safeParse(parseJson(out));
            const used = Object.entries(data?.modelUsage ?? {})
                .sort(([, a], [, b]) => b.outputTokens - a.outputTokens);
            return {
                model: used[0]?.[0],
                said: out,
                input: used.reduce((sum, [, one]) => sum + inputOf(one), 0),
                output: used.reduce(
                    (sum, [, one]) => sum + one.outputTokens, 0
                ),
                read: () => readAnswer(data, out, question.schema)
            };
        });
    }

    private async outputOf(
        question: Question<unknown>, tools: string
    ): Promise<string> {
        const { prompt, signal } = question;
        try {
            return await runClaude(
                this.argsFor(question, tools), prompt,
                step => logStep(this.source, step), signal
            );
        } catch (err) {
            signal?.throwIfAborted();
            console.error('[ai] claude failed', err);
            throw new HttpError('aiFailed', 502, errorText(err));
        }
    }
}
