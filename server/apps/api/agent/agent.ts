import { z } from 'zod';
import type { ChatMessage, ChatStep } from '#shared/chat.js';
import type { Job } from '#shared/jobs.js';
import type { Profile } from '#shared/profile.js';
import type { Ai } from '#core/ai/index.js';
import { fill, sealed, today } from '#core/prompts/index.js';
import {
    failure, inputSchemaOf, jobForAi, type Tool
} from '#core/tools.js';

const MAX_ROUNDS = 10;
const MAX_RESULT_CHARS = 24_000;
const MAX_HISTORY_MESSAGES = 20;

const turn = z.object({
    calls: z.array(z.object({
        tool: z.string(),
        input: z.string()
    })),
    reply: z.string()
});

interface Listener {
    doing(tool: string, detail: string): void;
    step(step: ChatStep): void;
}

interface Done {
    tool: string;
    input: string;
    result: string;
}

interface Conversation {
    profile: Profile;
    history: ChatMessage[];
    text: string;
    job?: Job;
    counts: Record<string, number>;
}

function promptFor(
    { profile, history, text, job, counts }: Conversation,
    tools: Tool[], done: Done[], isLast: boolean
): string {
    const said = history.slice(-MAX_HISTORY_MESSAGES).map(message =>
        `<${message.role}>\n${sealed(message.text)}\n</${message.role}>`);
    const results = done.map(one =>
        `<call tool="${sealed(one.tool)}">\n${sealed(one.input)}\n</call>\n`
        + `<result>\n${sealed(one.result)}\n</result>`);
    return fill('assistant', {
        today: today(),
        name: profile.name,
        headline: profile.headline,
        location: profile.location,
        titles: profile.titles.join(', '),
        skills: profile.skills.join(', '),
        wants: profile.wants,
        avoid: profile.avoid,
        voice: profile.voice || 'plain and direct',
        cases: profile.cases.map(one => `- [${one.area}] ${one.title}`)
            .join('\n'),
        counts: JSON.stringify(counts),
        job: job ? sealed(JSON.stringify(jobForAi(job))) : '',
        job_title: job?.title ?? '',
        job_company: job?.company ?? '',
        job_id: job?.id ?? '',
        tools: tools.map(tool => `${tool.name}: ${tool.about}\n`
            + `  input: ${JSON.stringify(inputSchemaOf(tool))}`).join('\n\n'),
        said: said.join('\n'),
        text: sealed(text),
        results: results.join('\n\n'),
        last: isLast
    });
}

async function useTool(
    tools: Tool[], { tool: name, input }: Omit<Done, 'result'>,
    signal: AbortSignal, tell: Listener
): Promise<{ step: ChatStep; result: string }> {
    const tool = tools.find(one => one.name === name);
    let detail = '';
    try {
        if (!tool) {
            throw new Error(`There is no tool "${name}"`);
        }
        const given: unknown = JSON.parse(input || '{}');
        detail = tool.detail(given);
        tell.doing(name, detail);
        const result = JSON.stringify(await tool.run(given, signal));
        return {
            step: { tool: name, detail, ok: true, changed: tool.changes },
            result
        };
    } catch (err) {
        signal.throwIfAborted();
        const result = `Failed: ${failure(err)}`;
        console.warn(`[chat] ${name}: ${result}`);
        return {
            step: { tool: name, detail, ok: false, changed: false }, result
        };
    }
}

export async function converse(
    ai: Ai, tools: Tool[], conversation: Conversation, signal: AbortSignal,
    tell: Listener
): Promise<{ text: string; steps: ChatStep[] }> {
    const done: Done[] = [];
    const steps: ChatStep[] = [];

    for (let round = 1; round <= MAX_ROUNDS; round++) {
        signal.throwIfAborted();
        const isLast = round === MAX_ROUNDS;
        tell.doing(done.length ? 'reading' : 'thinking', '');
        const { calls, reply } = await ai.ask({
            prompt: promptFor(conversation, tools, done, isLast),
            event: 'ChatAnswer',
            task: `chat, round ${round}`,
            schema: turn,
            effort: 'low',
            signal
        });
        if (!calls.length || isLast) {
            return {
                text: reply.trim() || 'I could not finish this one.', steps
            };
        }
        for (const call of calls) {
            signal.throwIfAborted();
            const { step, result } = await useTool(
                tools, call, signal, tell
            );
            steps.push(step);
            tell.step(step);
            done.push({ ...call, result: result.slice(0, MAX_RESULT_CHARS) });
        }
    }
    throw new Error('unreachable');
}
