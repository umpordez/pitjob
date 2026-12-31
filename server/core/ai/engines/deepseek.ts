import { deepseekSearch, type WebSearch } from '../web-search/apis.js';
import { ChatEngine } from './chat-engine.js';

export class DeepSeek extends ChatEngine {
    static readonly envKey = 'DEEPSEEK_API_KEY';

    readonly name = 'DeepSeek';
    readonly defaultModel = 'deepseek-flash';
    protected readonly url = 'https://api.deepseek.com';

    protected override get webSearch(): WebSearch {
        return deepseekSearch(this.key);
    }
}
