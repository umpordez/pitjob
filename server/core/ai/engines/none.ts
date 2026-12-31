import { HttpError } from '#core/errors.js';
import { AiEngine } from './base-engine.js';

export class NoAi extends AiEngine {
    readonly name = 'No AI';
    readonly defaultModel = '';
    readonly canSearch = false;

    override get isReady(): boolean {
        return false;
    }

    async answer(): Promise<never> {
        throw new HttpError('noAi', 409, 'No AI is set up');
    }

    async search(): Promise<never> {
        return this.answer();
    }

    async models(): Promise<string[]> {
        return [];
    }
}
