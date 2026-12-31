import { useEffect, useRef, useState } from 'react';
import { useSearchParams, type NavigateOptions } from 'react-router-dom';

const TYPING_PAUSE = 300;

export type UrlChanges = Record<string, string | number | boolean | undefined>;

export function withChanges(params: URLSearchParams, changes: UrlChanges): URLSearchParams {
    const next = new URLSearchParams(params);
    for (const [name, value] of Object.entries(changes)) {
        next.delete(name);
        if (value) {
            next.set(name, String(value));
        }
    }
    return next;
}

export function useListUrl() {
    const [params, setParams] = useSearchParams();
    return {
        params,
        page: Math.max(1, Math.trunc(Number(params.get('page'))) || 1),
        search: params.get('search') || undefined,
        narrow: (changes: UrlChanges, options?: NavigateOptions) =>
            setParams(withChanges(params, { page: undefined, ...changes }), options)
    };
}

export function useSearchText(alsoClear: UrlChanges = {}) {
    const { params, search = '', narrow } = useListUrl();
    const [text, setText] = useState(search);
    const sent = useRef(search);

    useEffect(() => {
        if (search !== sent.current) {
            sent.current = search;
            setText(search);
        }
    }, [search]);

    useEffect(() => {
        if (text === sent.current) {
            return;
        }
        const timer = setTimeout(() => {
            sent.current = text;
            narrow({ ...alsoClear, search: text }, { replace: !!search });
        }, TYPING_PAUSE);
        return () => clearTimeout(timer);
    }, [text, params]);

    return [text, setText] as const;
}
