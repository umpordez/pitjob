import { z } from 'zod';
import { track } from '#core/audit.js';
import { logStep } from '#core/log.js';
import { withoutKey } from '#core/util.js';
import type { Ai, Question } from '../types.js';

export interface EngineOptions {
    key?: string;
    model?: string;
    url?: string;
    searchKey?: string;
}

export interface Reply<T> {
    model?: string | null;
    input: number;
    output: number;
    said: string;
    read(): T;
}

export const tokenCount = z.number().nullish().transform(value => value ?? 0);

const CHARS_PER_TOKEN = 4;

const { format: compactNumber } = new Intl.NumberFormat('en', {
    notation: 'compact', maximumFractionDigits: 1
});

const versionsSeen = new Map<string, string>();

export abstract class AiEngine implements Ai {
    abstract readonly name: string;
    abstract readonly defaultModel: string;
    abstract readonly canSearch: boolean;

    constructor(protected readonly options: EngineOptions = {}) {}

    abstract answer<T>(question: Question<T>): Promise<T>;
    abstract search<T>(question: Question<T>): Promise<T>;
    abstract models(): Promise<string[]>;

    get isReady(): boolean {
        return true;
    }

    get model(): string {
        return this.options.model || this.defaultModel;
    }

    async ask<T>(question: Question<T>): Promise<T> {
        return question.web ? this.search(question) : this.answer(question);
    }

    clean(text: string): string {
        return withoutKey(text, this.options.key ?? '');
    }

    protected logged<T>(
        { event, task, prompt }: Question<T>, work: () => Promise<Reply<T>>
    ): Promise<T> {
        const { source } = this;
        const what = `(${this.version}) ${task}`;
        const tokens = Math.round(prompt.length / CHARS_PER_TOKEN);
        logStep(source, `~${compactNumber(tokens)} in ${what}...`);
        return track({
            kind: 'ai', event, source, what, request: prompt,
            clean: text => this.clean(text)
        }, async seen => {
            const { model, input, output, said, read } = await work();
            versionsSeen.set(this.versionKey, model || this.version);
            seen.what = `${compactNumber(input)} in, ${compactNumber(output)} out `
                + `(${this.version}) ${task}`;
            seen.response = said;
            return read();
        });
    }

    protected get source(): string {
        return this.name.toLowerCase();
    }

    private get version(): string {
        return versionsSeen.get(this.versionKey)
            ?? (this.model || 'default model');
    }

    private get versionKey(): string {
        return `${this.name} ${this.model}`;
    }
}
