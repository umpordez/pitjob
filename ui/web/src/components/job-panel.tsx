import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { ErrorBoundary } from '@/components/error-boundary';
import { JobDetail } from '@/components/job-detail';
import { useOpenJob } from '@/hooks/use-open-job';
import { isTyping } from '@/lib/utils';

export function JobPanel() {
    const { pathname } = useLocation();
    const { id } = useOpenJob();
    return id && pathname !== '/jobs' && <OpenPanel id={id} />;
}

function OpenPanel({ id }: { id: string }) {
    const { t } = useTranslation();
    const { open } = useOpenJob();

    useEffect(() => {
        function handleKey(e: KeyboardEvent) {
            if (e.key === 'Escape' && !e.defaultPrevented && !isTyping(e.target)) {
                open(null);
            }
        }
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    });

    return (
        <aside
            aria-label={t('jobs.panel')}
            className={
                'fixed inset-y-0 right-0 z-30 w-full border-l bg-background md:w-[40rem] '
                + 'xl:static xl:w-[44%] xl:shrink-0'
            }
        >
            <ErrorBoundary key={id}>
                <JobDetail id={id} isPanel />
            </ErrorBoundary>
        </aside>
    );
}
