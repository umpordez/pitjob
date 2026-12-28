import { useState, type FormEvent } from 'react';
import { Copy, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Choices } from '@/components/choices';
import { DayPicks } from '@/components/day-picks';
import { Field } from '@/components/field';
import { ScoreBadge } from '@/components/score-badge';
import { Button } from '@/components/ui/button';
import {
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useCopy } from '@/hooks/use-copy';
import { useReadReply, useSaveReply } from '@/hooks/use-replies';
import { useSettings } from '@/hooks/use-settings';
import { cn } from '@/lib/utils';
import {
    REPLY_KINDS,
    statusAfter,
    type ReplyFound,
    type ReplyKind,
    type ReplyMatch,
    type ReplySaved
} from '@shared/replies';

const BY_HAND: ReplyFound = {
    reply: {
        kind: 'rejection', company: '', title: '', summary: '',
        automatic: false, received_on: null, next_on: null, draft: ''
    },
    matches: [],
    best: null
};

export function ReplyDialog({ job, onClose }: {
    job?: ReplyMatch;
    onClose: () => void;
}) {
    const { t } = useTranslation();
    const { data: settings } = useSettings();
    const read = useReadReply();
    const [text, setText] = useState('');
    const [found, setFound] = useState<ReplyFound | null>(null);
    const [saved, setSaved] = useState<ReplySaved | null>(null);
    const hasAi = settings?.provider !== 'none';

    function handleRead(e: FormEvent) {
        e.preventDefault();
        read.mutate(text, { onSuccess: setFound });
    }

    return (
        <DialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto">
            <DialogHeader>
                <DialogTitle>{t(saved ? 'reply.saved' : 'reply.title')}</DialogTitle>
                <DialogDescription>
                    {saved
                        ? t('reply.moved', {
                            title: saved.job.title, status: t(`status.${saved.job.status}`)
                        })
                        : t('reply.hint')}
                </DialogDescription>
            </DialogHeader>
            {!found && (
                <form onSubmit={handleRead} className="space-y-4">
                    <Textarea
                        rows={10}
                        required
                        autoFocus
                        minLength={10}
                        maxLength={30_000}
                        value={text}
                        aria-label={t('reply.paste')}
                        placeholder={t('reply.paste')}
                        onChange={e => setText(e.target.value)}
                    />
                    {!hasAi && (
                        <p className="text-sm text-muted-foreground">{t('errors.noAi')}</p>
                    )}
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setFound(BY_HAND)}
                        >
                            {t('reply.byHand')}
                        </Button>
                        <Button type="submit" disabled={read.isPending || !hasAi}>
                            <Sparkles />
                            {t(read.isPending ? 'reply.reading' : 'reply.read')}
                        </Button>
                    </DialogFooter>
                </form>
            )}
            {found && !saved && (
                <ReplyForm
                    found={job ? { ...found, matches: [job], best: job.id } : found}
                    isKnown={!!job}
                    message={text}
                    onSaved={setSaved}
                />
            )}
            {found && saved && <WhatNow found={found} saved={saved} onClose={onClose} />}
        </DialogContent>
    );
}

function ReplyForm({ found, isKnown, message, onSaved }: {
    found: ReplyFound;
    isKnown: boolean;
    message: string;
    onSaved: (saved: ReplySaved) => void;
}) {
    const { t } = useTranslation();
    const save = useSaveReply();
    const { reply, matches, best } = found;
    const [jobId, setJobId] = useState(best ?? '');
    const [kind, setKind] = useState<ReplyKind>(reply.kind);
    const [values, setValues] = useState({
        title: reply.title, company: reply.company, summary: reply.summary,
        applied_on: ''
    });
    const [remindOn, setRemindOn] = useState(reply.next_on);
    const change = (changes: Partial<typeof values>) =>
        setValues(current => ({ ...current, ...changes }));
    const picked = matches.find(match => match.id === jobId);
    const reminder = kind === 'rejection'
        ? ''
        : remindOn ?? picked?.follow_up_on?.slice(0, 10) ?? '';

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        save.mutate({
            job_id: jobId || null, kind, message,
            title: values.title, company: values.company,
            summary: values.summary,
            received_on: reply.received_on,
            applied_on: values.applied_on || null,
            follow_up_on: reminder || null
        }, { onSuccess: onSaved });
    }

    return (
        <form onSubmit={handleSubmit} className="space-y-4">
            {matches.length > 0 && !isKnown && (
                <fieldset className="space-y-2">
                    <legend className="text-sm font-medium">{t('reply.job')}</legend>
                    <div className="max-h-60 space-y-1.5 overflow-y-auto p-0.5">
                        {matches.map(match => (
                            <JobOption
                                key={match.id}
                                checked={match.id === jobId}
                                title={match.title}
                                note={`${match.company} · ${t(`status.${match.status}`)}`}
                                onPick={() => setJobId(match.id)}
                            />
                        ))}
                        <JobOption
                            checked={!jobId}
                            title={t('reply.otherJob')}
                            onPick={() => setJobId('')}
                        />
                    </div>
                </fieldset>
            )}
            {!jobId && (
                <>
                    <p className="text-sm text-muted-foreground">{t('reply.notHere')}</p>
                    <Field
                        label={t('jobs.jobTitle')}
                        value={values.title}
                        maxLength={300}
                        required
                        onChange={e => change({ title: e.target.value })}
                    />
                    <Field
                        label={t('jobs.company')}
                        value={values.company}
                        maxLength={200}
                        onChange={e => change({ company: e.target.value })}
                    />
                </>
            )}
            <div className="space-y-2">
                <Label>{t('reply.kind')}</Label>
                <Choices
                    label={t('reply.kind')}
                    options={REPLY_KINDS.map(one => ({
                        value: one, label: t(`reply.kinds.${one}`)
                    }))}
                    value={kind}
                    onChange={setKind}
                />
                <p className="text-sm text-muted-foreground">
                    {t('reply.goesTo', {
                        status: t(`status.${statusAfter(kind, picked?.status ?? 'applied')}`)
                    })}
                </p>
            </div>
            <div className="space-y-2">
                <Label htmlFor="reply-summary">{t('reply.summary')}</Label>
                <Textarea
                    id="reply-summary"
                    rows={3}
                    maxLength={1000}
                    value={values.summary}
                    onChange={e => change({ summary: e.target.value })}
                />
            </div>
            {kind !== 'rejection' && (
                <div className="space-y-2">
                    <Label>{t('reply.remind')}</Label>
                    <DayPicks
                        label={t('reply.remind')}
                        value={reminder}
                        onChange={setRemindOn}
                    />
                </div>
            )}
            {!picked?.applied_on && (
                <Field
                    label={t('reply.appliedOn')}
                    type="date"
                    value={values.applied_on}
                    max={reply.received_on ?? undefined}
                    onChange={e => change({ applied_on: e.target.value })}
                />
            )}
            <DialogFooter>
                <Button type="submit" disabled={save.isPending}>
                    {t(save.isPending ? 'common.saving' : 'common.save')}
                </Button>
            </DialogFooter>
        </form>
    );
}

function JobOption({ checked, title, note, onPick }: {
    checked: boolean;
    title: string;
    note?: string;
    onPick: () => void;
}) {
    return (
        <label
            className={cn(
                'flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2 text-sm',
                checked ? 'border-primary bg-primary/10' : 'hover:bg-accent'
            )}
        >
            <input
                type="radio"
                name="reply-job"
                checked={checked}
                onChange={onPick}
                className="shrink-0 accent-primary"
            />
            <span className="min-w-0">
                <span className="block font-medium">{title}</span>
                {note && <span className="block text-muted-foreground">{note}</span>}
            </span>
        </label>
    );
}

function WhatNow({ found, saved, onClose }: {
    found: ReplyFound;
    saved: ReplySaved;
    onClose: () => void;
}) {
    const { t } = useTranslation();
    const copy = useCopy();
    const { draft, automatic } = found.reply;
    const { job, next } = saved;
    const isRejected = job.status === 'rejected';
    return (
        <div className="space-y-5">
            {isRejected && automatic && <p>{t('reply.template')}</p>}
            {job.status === 'interview' && (
                <Button asChild>
                    <Link to={`/jobs?status=interview&job=${job.id}&tab=apply`} onClick={onClose}>
                        {t('pipeline.prepare')}
                    </Link>
                </Button>
            )}
            {draft && (
                <div className="space-y-2">
                    <div className="flex items-center justify-between gap-3">
                        <h3 className="font-semibold">{t('reply.draft')}</h3>
                        <Button size="sm" variant="outline" onClick={() => void copy(draft)}>
                            <Copy />
                            {t('reply.copy')}
                        </Button>
                    </div>
                    <p className="whitespace-pre-wrap rounded-lg border bg-background p-3 text-sm">
                        {draft}
                    </p>
                </div>
            )}
            {next.length > 0 && (
                <div>
                    <h3 className="pb-1 font-semibold">{t('reply.next')}</h3>
                    <ul className="-mx-2">
                        {next.map(one => (
                            <li key={one.id}>
                                <Link
                                    to={`/jobs?job=${one.id}`}
                                    onClick={onClose}
                                    className="flex items-baseline gap-3 rounded-md px-2 py-1.5 hover:bg-accent"
                                >
                                    <ScoreBadge job={one} />
                                    <span className="min-w-0 flex-1 truncate">
                                        <span className="font-medium">{one.title}</span>
                                        <span className="text-muted-foreground">
                                            {`, ${one.company}`}
                                        </span>
                                    </span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            <DialogFooter>
                <Button variant="outline" onClick={onClose}>{t('common.close')}</Button>
            </DialogFooter>
        </div>
    );
}
