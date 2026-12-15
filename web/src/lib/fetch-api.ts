import i18n from '@/i18n';
import type { ErrorCode } from '@shared/errors';

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

/**
 * Calls the API and returns its JSON. Anything else throws an Error
 * whose message is already in the user's language, ready for a toast.
 *
 * @param path - after `/api/`, e.g. `items`
 * @param body - query string on GET; JSON otherwise
 */
export default async function fetchApi<T = { ok: boolean }>(
    path: string,
    body?: object,
    method: Method = 'GET'
): Promise<T> {
    const isGet = method === 'GET';
    const query = new URLSearchParams(
        Object.entries(isGet && body ? body : {})
            .filter(([, value]) => value !== undefined)
            .map(([key, value]) => [key, String(value)])
    );

    let response: Response;
    try {
        response = await fetch(`/api/${path}?${query}`, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: isGet ? undefined : JSON.stringify(body)
        });
    } catch (err) {
        console.error(err);
        throw new Error(i18n.t('errors.network'), { cause: err });
    }

    const data = await response.json().catch(err => {
        console.error(err);
        return { code: 'internal' };
    });
    if (!response.ok) {
        throw new Error(i18n.t(`errors.${data.code as ErrorCode}`));
    }
    return data;
}
