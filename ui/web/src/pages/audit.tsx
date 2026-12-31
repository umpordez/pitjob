import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Navigate } from 'react-router-dom';
import { PageHeader } from '@/components/page';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useAudit, useAuditEntry, useClearAudit } from '@/hooks/use-audit';
import { useConfirm } from '@/hooks/use-confirm';
import { usePagedSearch } from '@/hooks/use-paged-search';
import { useSettings } from '@/hooks/use-settings';
import { cn, formatDateTime, formatNumber, formatTime } from '@/lib/utils';
import { AUDIT_KINDS, hasFailed, type AuditKind, type AuditRow } from '@shared/audit';

const STEP = 100;

export default function AuditPage() {
    const { t } = useTranslation();
    const confirm = useConfirm();
    const { data: settings } = useSettings();
    const [kind, setKind] = useState<AuditKind>();
    const [limit, setLimit] = useState(STEP);
    const [open, setOpen] = useState<string>();
    const { search, setSearch, filters } = usePagedSearch();
    const clear = useClearAudit();
    const { data } = useAudit(
        { kind, search: filters.search, limit }, !!settings?.dev_mode
    );

    if (settings && !settings.dev_mode) {
        return <Navigate to="/settings#dev" replace />;
    }

    async function handleClear() {
        const ok = await confirm({
            title: t('audit.clearTitle'),
            description: t('audit.clearBody'),
            confirmLabel: t('audit.clear'),
            variant: 'destructive'
        });
        if (ok) {
            clear.mutate();
        }
    }

    return (
        <div className="space-y-4">
            <PageHeader title={t('audit.title')} />
            <div className="flex flex-wrap items-center gap-1">
                {[undefined, ...AUDIT_KINDS].map(option => (
                    <Button
                        key={option ?? 'all'}
                        size="sm"
                        variant={option === kind ? 'secondary' : 'ghost'}
                        aria-pressed={option === kind}
                        onClick={() => {
                            setKind(option);
                            setLimit(STEP);
                        }}
                    >
                        {t(`audit.groups.${option ?? 'all'}`)}
                    </Button>
                ))}
                <Input
                    className="w-full sm:ml-2 sm:w-72"
                    value={search}
                    placeholder={t('audit.search')}
                    aria-label={t('audit.search')}
                    onChange={event => setSearch(event.target.value)}
                />
                <Button
                    size="sm"
                    variant="outline"
                    className="ml-auto"
                    disabled={!data?.total || clear.isPending}
                    onClick={() => void handleClear()}
                >
                    {t('audit.clear')}
                </Button>
            </div>

            {!data && <Skeleton className="h-40" />}
            {data && !data.rows.length && (
                <p className="py-8 text-center text-muted-foreground">{t('audit.empty')}</p>
            )}
            {!!data?.rows.length && (
                <ul className="divide-y rounded-lg border bg-card">
                    {data.rows.map(row => (
                        <li key={row.id}>
                            <Line
                                row={row}
                                open={open === row.id}
                                onToggle={() => setOpen(open === row.id ? undefined : row.id)}
                            />
                            {open === row.id && <Whole id={row.id} />}
                        </li>
                    ))}
                </ul>
            )}
            {data && data.rows.length < data.total && (
                <div className="flex items-center gap-3">
                    <Button size="sm" variant="outline" onClick={() => setLimit(limit + STEP)}>
                        {t('history.more')}
                    </Button>
                    <span className="text-sm tabular-nums text-muted-foreground">
                        {t('history.shown', {
                            shown: formatNumber(data.rows.length),
                            total: formatNumber(data.total)
                        })}
                    </span>
                </div>
            )}
        </div>
    );
}

function Line({ row, open, onToggle }: {
    row: AuditRow;
    open: boolean;
    onToggle: () => void;
}) {
    return (
        <button
            type="button"
            aria-expanded={open}
            onClick={onToggle}
            className={cn(
                'flex w-full flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-2 text-left text-sm',
                'hover:bg-accent'
            )}
        >
            <ChevronRight
                className={cn('h-3.5 w-3.5 shrink-0 self-center', open && 'rotate-90')}
            />
            <time
                dateTime={row.utc_created_on}
                title={formatDateTime(row.utc_created_on)}
                className="shrink-0 tabular-nums text-muted-foreground"
            >
                {formatTime(row.utc_created_on)}
            </time>
            <span
                className={cn(
                    'shrink-0 font-medium lg:w-64', hasFailed(row) && 'text-destructive'
                )}
            >
                {row.name}
            </span>
            <span className="min-w-0 flex-1 basis-80 truncate" title={row.summary}>
                <span className="text-muted-foreground">{`[${row.source}] `}</span>
                {row.summary}
                {row.error && <span className="text-destructive">{` ${row.error}`}</span>}
            </span>
        </button>
    );
}

function Whole({ id }: { id: string }) {
    const { t } = useTranslation();
    const { data: entry, error } = useAuditEntry(id);
    if (error) {
        return <p className="px-4 pb-4 text-sm text-destructive">{error.message}</p>;
    }
    if (!entry) {
        return <Skeleton className="m-4 h-40" />;
    }
    const show = entry.kind === 'ai' ? indented : withBodyIndented;
    return (
        <div className="space-y-3 px-4 pb-4 pt-1">
            {entry.error && <p className="text-sm text-destructive">{entry.error}</p>}
            <div className="grid gap-3 xl:grid-cols-2">
                <Text
                    title={t(entry.kind === 'ai' ? 'audit.prompt' : 'audit.sent')}
                    text={show(entry.request)}
                />
                <Text title={t('audit.got')} text={show(entry.response) || t('audit.nothing')} />
            </div>
        </div>
    );
}

function indented(text: string): string {
    try {
        return JSON.stringify(JSON.parse(text), null, 2);
    } catch {
        return text;
    }
}

function withBodyIndented(http: string): string {
    const body = http.indexOf('\n\n') + 2;
    return http.slice(0, body) + indented(http.slice(body));
}

function Text({ title, text }: { title: string; text: string }) {
    return (
        <section className="min-w-0 space-y-1">
            <h2 className="text-sm font-semibold">{title}</h2>
            <pre
                className={cn(
                    'max-h-[32rem] overflow-auto whitespace-pre-wrap break-words rounded-md border',
                    'bg-background p-3 text-xs'
                )}
            >
                {text}
            </pre>
        </section>
    );
}
