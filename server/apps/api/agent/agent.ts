import { z } from 'zod';
import type { ChatMessage, ChatStep } from '../../../shared/chat.js';
import type { Job } from '../../../shared/jobs.js';
import type { Profile } from '../../../shared/profile.js';
import type { Ai } from '../../../core/ai/index.js';
import { fill, sealed, today } from '../../../core/prompts/index.js';
import {
    failure, takes, whole, type Tool
} from '../../../core/tools.js';

const MAX_ROUNDS = 10;
const MAX_RESULT = 24_000;
const MAX_HISTORY = 20;

const turn = z.object({
    calls: z.array(z.object({
        tool: z.string(),
        input: z.string()
    })),
    reply: z.string()
});

interface Done {
    tool: string;
    input: string;
    result: string;
}

export interface Conversation {
    profile: Profile;
    history: ChatMessage[];
    text: string;
    job?: Job;
    counts: Record<string, number>;
}

function prompt(
    { profile, history, text, job, counts }: Conversation,
    tools: Tool[], done: Done[], last: boolean
): string {
    const said = history.slice(-MAX_HISTORY).map(message =>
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
        job: job ? sealed(JSON.stringify(whole(job))) : '',
        job_title: job?.title ?? '',
        job_company: job?.company ?? '',
        job_id: job?.id ?? '',
        tools: tools.map(tool => `${tool.name}: ${tool.about}\n`
            + `  input: ${JSON.stringify(takes(tool))}`).join('\n\n'),
        said: said.join('\n'),
        text: sealed(text),
        results: results.join('\n\n'),
        last
    });
}

export async function converse(
    ai: Ai, tools: Tool[], conversation: Conversation, signal: AbortSignal,
    tell: {
        doing(tool: string, detail: string): void;
        step(step: ChatStep): void;
    }
): Promise<{ text: string; steps: ChatStep[] }> {
    const done: Done[] = [];
    const steps: ChatStep[] = [];

    for (let round = 1; round <= MAX_ROUNDS; round++) {
        signal.throwIfAborted();
        const last = round === MAX_ROUNDS;
        tell.doing(done.length ? 'reading' : 'thinking', '');
        const { calls, reply } = await ai.ask({
            prompt: prompt(conversation, tools, done, last),
            event: 'ChatAnswer',
            task: `chat, round ${round}`,
            schema: turn,
            effort: 'low',
            signal
        });
        if (!calls.length || last) {
            return {
                text: reply.trim() || 'I could not finish this one.', steps
            };
        }
        for (const call of calls) {
            signal.throwIfAborted();
            const tool = tools.find(({ name }) => name === call.tool);
            let detail = '';
            let result: string;
            let ok = true;
            try {
                if (!tool) {
                    throw new Error(`There is no tool "${call.tool}"`);
                }
                const input: unknown = JSON.parse(call.input || '{}');
                detail = tool.detail(input);
                tell.doing(call.tool, detail);
                result = JSON.stringify(await tool.run(input, signal));
            } catch (err) {
                signal.throwIfAborted();
                result = `Failed: ${failure(err)}`;
                console.warn(`[chat] ${call.tool}: ${result}`);
                ok = false;
            }
            const step = {
                tool: call.tool, detail, ok, changed: ok && !!tool?.changes
            };
            steps.push(step);
            tell.step(step);
            done.push({
                tool: call.tool, input: call.input,
                result: result.slice(0, MAX_RESULT)
            });
        }
    }
    throw new Error('unreachable');
}
