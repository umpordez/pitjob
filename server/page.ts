import { HttpError } from './errors.js';
import { toText } from './sources/index.js';

const MAX_CHARS = 30_000;

/**
 * The text of a page, or '' when it has close to none: many career
 * pages only fill in with JavaScript.
 */
export async function readPage(url: string): Promise<string> {
    let response: Response;
    try {
        response = await fetch(url, {
            signal: AbortSignal.timeout(20_000),
            headers: { 'User-Agent': 'jobpit' }
        });
    } catch (err) {
        console.warn(`[page] ${url} did not answer`, err);
        return '';
    }
    if (!response.ok) {
        if (response.status === 404 || response.status === 410) {
            throw new HttpError('unreachable', 422, `${url} is gone`);
        }
        return '';
    }
    const text = toText(await response.text()).slice(0, MAX_CHARS);
    return text.length > 600 ? text : '';
}
