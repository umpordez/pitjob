import { z } from 'zod';
import type { AiEvent } from '#shared/audit.js';
import { HttpError } from '../errors.js';

export interface Question<T> {
    event: AiEvent;
    task: string;
    prompt: string;
    schema: z.ZodType<T>;
    web?: boolean;
    searchOnly?: boolean;
    effort?: 'low' | 'high';
    signal?: AbortSignal;
}

export interface Ai {
    name: string;
    canSearch: boolean;
    ask<T>(question: Question<T>): Promise<T>;
}

export function schemaOf(
    schema: z.ZodType, io: 'input' | 'output' = 'output'
): object {
    const { $schema: _draft, ...rest } = z.toJSONSchema(schema, { io });
    return rest;
}

export function schemaText(schema: z.ZodType): string {
    return JSON.stringify(schemaOf(schema));
}

export function askForJson(prompt: string, schema: z.ZodType): string {
    return `${prompt}\n\nAnswer with one JSON object in a \`\`\`json block, `
        + `and nothing after it. It must match this JSON Schema:\n`
        + schemaText(schema);
}

export function readJson<T>(text: string, schema: z.ZodType<T>): T {
    const fenced = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)].pop();
    const raw = fenced?.[1]
        ?? text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
    try {
        return schema.parse(JSON.parse(raw));
    } catch (err) {
        console.error('[ai] unusable answer', text.slice(0, 2000), err);
        throw new HttpError(
            'aiFailed', 502, 'The AI answered in a shape that cannot be read'
        );
    }
}
