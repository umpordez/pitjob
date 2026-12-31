import { useState } from 'react';
import {
    Ban, Check, Copy, ExternalLink, Inbox, Mail, RotateCcw, Star
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ReplyDialog } from '@/components/reply-dialog';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { clickHandlers } from '@/hooks/use-history';
import { useCloseJob, useSaveJob } from '@/hooks/use-jobs';
import { useMarkDuplicate } from '@/hooks/use-mark-duplicate';
import { isApplied, titleWithDate } from '@/lib/facts';
import { cn } from '@/lib/utils';
import type { Applied, Job, Status } from '@shared/jobs';
import { linkTo } from '@shared/parser/links';

export function JobActions({ job, isDuplicate, same, onMove, onDuplicate }: {
    job: Job;
    isDuplicate: boolean;
    same: Applied[];
    onMove: (job: Job, status: Status) => void;
    onDuplicate: (originalId: string) => void;
}) {
    const { t } = useTranslation();
    const save = useSaveJob();
    const close = useCloseJob();
    const [replying, setReplying] = useState(false);
    const link = linkTo(job.url);
    const closed = !!job.utc_closed_on;
    return (
        <div className="mt-4 flex flex-wrap items-center gap-2">
            {link && (
                <Button asChild size="sm">
                    <a
                        href={job.url}
                        target="_blank"
                        rel="noreferrer"
                        {...clickHandlers(job.id, 'opened', job.url)}
                    >
                        <ExternalLink />
                        {t(job.via ? 'jobs.openVia' : 'jobs.openOn', {
                            host: link.host, via: job.via
                        })}
                    </a>
                </Button>
            )}
            <Button
                size="sm"
                variant="outline"
                aria-pressed={job.favorite}
                onClick={() => save.mutate({ id: job.id, favorite: !job.favorite })}
            >
                <Star className={cn(job.favorite && 'fill-maybe text-maybe')} />
                {t('jobs.favorite')}
            </Button>
            {job.status === 'new' && (
                <>
                    <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onMove(job, 'archived')}
                    >
                        {t('jobs.dismiss')}
                    </Button>
                    <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onMove(job, 'applied')}
                    >
                        <Check />
                        {t('jobs.markApplied')}
                    </Button>
                </>
            )}
            {isApplied(job) && (
                <Button size="sm" variant="outline" onClick={() => setReplying(true)}>
                    <Mail />
                    {t('reply.got')}
                </Button>
            )}
            {!isDuplicate && ['applied', 'archived'].includes(job.status) && (
                <Button
                    size="sm"
                    variant="ghost"
                    className="text-muted-foreground"
                    onClick={() => onMove(job, 'new')}
                >
                    <Inbox />
                    {t('jobs.toInbox')}
                </Button>
            )}
            <Button
                size="sm"
                variant="ghost"
                className="text-muted-foreground"
                disabled={close.isPending}
                onClick={() => close.mutate({ id: job.id, closed: !closed })}
            >
                {closed ? <RotateCcw /> : <Ban />}
                {t(closed ? 'jobs.markOpen' : 'jobs.markClosed')}
            </Button>
            {isDuplicate && (
                <Button
                    size="sm"
                    variant="ghost"
                    className="text-muted-foreground"
                    onClick={() => onMove(job, job.applied_on ? 'applied' : 'new')}
                >
                    <RotateCcw />
                    {t('duplicate.unmark')}
                </Button>
            )}
            {same.length > 0 && (
                <DuplicateMenu job={job} same={same} onMarked={onDuplicate} />
            )}
            <Dialog open={replying} onOpenChange={setReplying}>
                {replying && <ReplyDialog job={job} onClose={() => setReplying(false)} />}
            </Dialog>
        </div>
    );
}

function DuplicateMenu({ job, same, onMarked }: {
    job: Job;
    same: Applied[];
    onMarked: (id: string) => void;
}) {
    const { t } = useTranslation();
    const mark = useMarkDuplicate();
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button size="sm" variant="ghost" className="text-muted-foreground">
                    <Copy />
                    {t('duplicate.mark')}
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-h-80 max-w-md overflow-y-auto">
                <DropdownMenuLabel>{t('duplicate.which')}</DropdownMenuLabel>
                {same.map(other => (
                    <DropdownMenuItem
                        key={other.id}
                        onSelect={() => mark(job, other.id, () => onMarked(other.id))}
                    >
                        {titleWithDate(other)}
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
