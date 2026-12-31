import { HttpError } from '#core/errors.js';
import { ChatEngine } from './base-chat-engine.js';

export class CustomAi extends ChatEngine {
    static readonly envKey = 'PITJOB_AI_KEY';

    readonly name = 'Custom AI';
    readonly defaultModel = '';

    override get isReady(): boolean {
        return true;
    }

    protected get url(): string {
        const address = this.options.url?.replace(/\/+$/, '');
        if (!address) {
            throw new HttpError('noAi', 409, 'The custom AI has no address');
        }
        return address;
    }
}
