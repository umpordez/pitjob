import { useSearchParams, type NavigateOptions } from 'react-router-dom';
import { changed } from '@/hooks/use-list-url';

export const TABS = ['read', 'apply', 'notes'] as const;

export type Tab = typeof TABS[number];

const CLOSED = { job: undefined, tab: undefined };

export function useOpenJob() {
    const [params, setParams] = useSearchParams();
    return {
        id: params.get('job'),
        tab: TABS.find(option => option === params.get('tab')) ?? 'read',
        linkTo: (job: string, tab?: Tab) =>
            `?${changed(params, tab ? { job, tab } : { job })}`,
        open: (job: string | null, options?: NavigateOptions) =>
            setParams(changed(params, job ? { job } : CLOSED), options),
        setTab: (tab: Tab) => setParams(changed(params, { tab }), { replace: true })
    };
}
