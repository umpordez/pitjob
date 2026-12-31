import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { Section, Stat } from '@/components/page';
import { Button } from '@/components/ui/button';
import { useHunt, useHunts, useStartHunt } from '@/hooks/use-hunts';
import { useJobs } from '@/hooks/use-jobs';
import { SETUP_KEY } from '@/hooks/use-setup';
import fetchApi from '@/lib/fetch-api';
import { invalidate } from '@/lib/query-client';
import { cn } from '@/lib/utils';
import type { JobFilters, JobPage } from '@shared/jobs';

const BEST_NEW_JOB: JobFilters = { status: 'new', sort: 'score', page: 1, limit: 1 };

export function FirstHunt({ web, score }: { web: boolean; score: boolean }) {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const start = useStartHunt();
    const started = useRef(false);
    const { data: hunts } = useHunts();
    const [id, setId] = useState<string>();
    const huntId = id ?? (start.isError ? hunts?.rows[0]?.id : undefined);
    const { data: hunt } = useHunt(huntId);
    const running = !hunt || hunt.status === 'running';
    const { data: jobs } = useJobs(BEST_NEW_JOB, running);

    useEffect(() => {
        if (!started.current) {
            started.current = true;
            start.mutate({ sources: true, web, score }, {
                onSuccess: found => setId(found.hunt.id)
            });
        }
    });

    const status = hunt?.status;
    useEffect(() => {
        if (status !== 'done') {
            return;
        }
        invalidate(['jobs'], ['hunts'], SETUP_KEY);
        void fetchApi<JobPage>('jobs', BEST_NEW_JOB).then(
            ({ rows }) => navigate(rows[0] ? `/jobs?job=${rows[0].id}` : '/jobs'),
            () => navigate('/jobs')
        );
    }, [status, navigate]);

    const failed = (start.isError && !huntId) || status === 'failed' || status === 'stopped';
    return (
        <Section
            title={(
                <span className={cn(running && !failed && 'animate-pulse')}>
                    {t(failed ? 'welcome.huntFailed' : 'welcome.hunting')}
                </span>
            )}
            subtitle={failed
                ? hunt?.error || start.error?.message || t('welcome.huntFailedBody')
                : t(web ? 'welcome.huntingWeb' : 'welcome.huntingBody')}
            action={(
                <Button asChild size="sm" variant={failed ? 'default' : 'outline'}>
                    <Link to={failed ? '/hunt' : '/jobs'}>
                        {t(failed ? 'welcome.toHunt' : 'welcome.toJobs')}
                    </Link>
                </Button>
            )}
        >
            <div className="flex gap-8 pb-4">
                <Stat label={t('welcome.newJobs')} value={jobs?.counts.new ?? 0} />
                <Stat label={t('hunt.scored')} value={hunt?.scored ?? 0} />
            </div>
            <ol className="max-h-64 space-y-1 overflow-y-auto text-sm">
                {[...hunt?.log ?? []].reverse().map((line, index) => (
                    <li
                        key={(hunt?.log.length ?? 0) - index}
                        className={cn(
                            'whitespace-pre-wrap break-words',
                            line.level === 'error' ? 'text-destructive' : 'text-muted-foreground'
                        )}
                    >
                        {line.text}
                    </li>
                ))}
            </ol>
        </Section>
    );
}
