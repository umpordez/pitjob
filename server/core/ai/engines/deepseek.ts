import { DeepSeekSearch } from '../web-search/deepseek-search.js';
import type { WebSearch } from '../web-search/base-search-api.js';
import { ChatEngine } from './base-chat-engine.js';

export class DeepSeek extends ChatEngine {
    static readonly envKey = 'DEEPSEEK_API_KEY';

    readonly name = 'DeepSeek';
    readonly defaultModel = 'deepseek-flash';
    protected readonly url = 'https://api.deepseek.com';

    protected override get webSearch(): WebSearch {
        return new DeepSeekSearch(this.key);
    }
}
