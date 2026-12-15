import { z } from 'zod';
import { HttpError } from '../errors.js';

export interface Question<T> {
    prompt: string;
    /** The shape of the answer. Keep it to strings, numbers and lists. */
    schema: z.ZodType<T>;
    /** Let it search the web and open pages. */
    web?: boolean;
    /**
     * How hard to think. Reading one posting is "low"; a search that
     * has to keep going is "high". Left out, the model's own default.
     */
    effort?: 'low' | 'high';
    signal?: AbortSignal;
}

export interface Ai {
    /** For the log: "Claude Code", "DeepSeek"… */
    name: string;
    canSearch: boolean;
    ask<T>(question: Question<T>): Promise<T>;
}

export function schemaText(schema: z.ZodType): string {
    // The `claude` command refuses a schema that names its own draft.
    const { $schema: _draft, ...rest } = z.toJSONSchema(schema);
    return JSON.stringify(rest);
}

/** For the AIs that answer in text: how to shape that text. */
export function askForJson(prompt: string, schema: z.ZodType): string {
    return `${prompt}\n\nAnswer with one JSON object in a \`\`\`json block, `
        + `and nothing after it. It must match this JSON Schema:\n`
        + schemaText(schema);
}

/** Finds the JSON in an answer and checks its shape. */
export function readJson<T>(text: string, schema: z.ZodType<T>): T {
    const fenced = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)].pop();
    const raw = fenced
        ? fenced[1]
        : text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
    try {
        return schema.parse(JSON.parse(raw));
    } catch (err) {
        console.error('[ai] unusable answer', text.slice(0, 2000), err);
        throw new HttpError(
            'aiFailed', 502, 'The AI answered in a shape that cannot be read'
        );
    }
}
