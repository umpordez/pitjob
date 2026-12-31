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

export const count = z.number().nullish().transform(value => value ?? 0);

const CHARS_PER_TOKEN = 4;

const { format: short } = new Intl.NumberFormat('en', {
    notation: 'compact', maximumFractionDigits: 1
});

const versions = new Map<string, string>();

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

    get version(): string {
        return versions.get(this.picked) ?? (this.model || 'default model');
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
        const source = this.name.toLowerCase();
        const what = `(${this.version}) ${task}`;
        const guess = short(Math.round(prompt.length / CHARS_PER_TOKEN));
        logStep(source, `~${guess} in ${what}...`);
        return track({
            kind: 'ai', event, source, what, request: prompt,
            clean: text => this.clean(text)
        }, async seen => {
            const { model, input, output, said, read } = await work();
            versions.set(this.picked, model || this.version);
            seen.what = `${short(input)} in, ${short(output)} out `
                + `(${this.version}) ${task}`;
            seen.response = said;
            return read();
        });
    }

    private get picked(): string {
        return `${this.name} ${this.model}`;
    }
}
