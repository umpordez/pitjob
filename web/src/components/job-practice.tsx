import { useRef, useState } from 'react';
import { ClipboardPaste, Download, RefreshCw, Sparkles, Upload } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { usePractice, usePracticed } from '@/hooks/use-jobs';
import { useSeconds } from '@/hooks/use-seconds';
import { formatCalendarDate, formatDate } from '@/lib/utils';
import type { Job } from '@shared/jobs';
import type { PracticeReport } from '@shared/practice';

const fileOf = (id: string) => `/api/jobs/${id}/practice.sayk`;

/**
 * An export of SayK has every try of everything, with what was said,
 * and can be several megabytes. Only the tries of this job go to the
 * server, and not their words.
 */
function triesOf(text: string, jobId: string): string {
    let data: unknown;
    try {
        // Shared as text, something may have come around it.
        data = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
    } catch (err) {
        // Sent as it is: the server says what is wrong with it.
        console.error('[practice] not JSON', err);
        return text;
    }
    const { attempts } = data as { attempts?: unknown };
    if (!Array.isArray(attempts)) {
        return text;
    }
    // As `itemOf` in shared/practice.ts, which would bring zod along.
    const mine = `pack:${jobId.toLowerCase()}:`;
    return JSON.stringify({
        attempts: attempts.flatMap((row: Record<string, unknown> | null) => {
            const { transcript: _said, ...rest } = row ?? {};
            const item = String(rest.item_id ?? rest.itemId ?? '');
            return item.toLowerCase().startsWith(mine) ? [rest] : [];
        })
    });
}

/**
 * The interview of this job as a file for SayK, the app on the phone
 * where it is practiced out loud, and how that practice went.
 */
export function PracticeBlock({ job, hasAi }: { job: Job; hasAi: boolean }) {
    const { t } = useTranslation();
    const make = usePractice();
    const read = usePracticed();
    const seconds = useSeconds(make.isPending);
    const fileInput = useRef<HTMLInputElement>(null);
    const [pasted, setPasted] = useState('');
    // The row of a list comes without it: nothing to say until the
    // whole job loads.
    if (job.practice === undefined) {
        return null;
    }
    const { pack, report } = job.practice ?? {};

    function handleMake(refresh: boolean) {
        make.mutate({ id: job.id, refresh }, {
            // An attachment: the page stays where it is.
            onSuccess: () => window.location.assign(fileOf(job.id))
        });
    }

    function handleRead(text: string) {
        read.mutate({ id: job.id, export: triesOf(text, job.id) }, {
            onSuccess: () => {
                setPasted('');
                toast.success(t('practice.loaded'));
            }
        });
    }

    return (
        <section className="space-y-3 rounded-lg border bg-card px-5 py-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <div className="min-w-48 flex-1">
                    <h3 className="font-semibold">{t('practice.title')}</h3>
                    <p className="text-sm text-muted-foreground">{t('practice.hint')}</p>
                </div>
                {pack && (
                    <Button asChild size="sm" variant="outline">
                        <a href={fileOf(job.id)} download>
                            <Download />
                            {t('practice.download')}
                        </a>
                    </Button>
                )}
                <Button
                    type="button"
                    size="sm"
                    variant={pack ? 'outline' : 'default'}
                    className="tabular-nums"
                    title={pack ? t('practice.againHint') : undefined}
                    disabled={!hasAi || make.isPending}
                    onClick={() => handleMake(!!pack)}
                >
                    {pack ? <RefreshCw /> : <Sparkles />}
                    {make.isPending
                        ? t('kit.writing', { seconds })
                        : t(pack ? 'practice.again' : 'practice.make')}
                </Button>
            </div>
            {pack && (
                <>
                    <p className="text-sm">
                        {t('practice.made', {
                            date: formatCalendarDate(pack.made_on),
                            count: pack.questions.length
                        })}
                        <span className="text-muted-foreground">
                            {` · ${pack.stages.map(stage => stage.name).join(' → ')}`}
                        </span>
                    </p>
                    {report && <Report report={report} />}
                    <div className="space-y-2">
                        <p className="text-sm">
                            <span className="font-semibold">
                                {t(report ? 'practice.loadAgain' : 'practice.load')}
                            </span>
                            <span className="text-muted-foreground">
                                {` ${t('practice.loadHint')}`}
                            </span>
                        </p>
                        {/* The phone shares it as a file or as text. */}
                        <Textarea
                            rows={2}
                            value={pasted}
                            placeholder={t('practice.paste')}
                            aria-label={t('practice.paste')}
                            className="font-mono text-xs"
                            onChange={e => setPasted(e.target.value)}
                        />
                        <div className="flex flex-wrap gap-2">
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={read.isPending || !pasted.trim()}
                                onClick={() => handleRead(pasted)}
                            >
                                <ClipboardPaste />
                                {t('practice.read')}
                            </Button>
                            <input
                                ref={fileInput}
                                type="file"
                                accept=".json,.txt,application/json,text/plain"
                                className="hidden"
                                onChange={async e => {
                                    const [file] = e.target.files ?? [];
                                    // The same file can be picked again.
                                    e.target.value = '';
                                    if (file) {
                                        handleRead(await file.text());
                                    }
                                }}
                            />
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={read.isPending}
                                onClick={() => fileInput.current?.click()}
                            >
                                <Upload />
                                {t('practice.file')}
                            </Button>
                        </div>
                    </div>
                </>
            )}
        </section>
    );
}

/** What to practice next shows first: what was never tried. */
function Report({ report }: { report: PracticeReport }) {
    const { t } = useTranslation();
    const { questions, never } = report;
    const done = (tried: boolean[]) => tried.filter(Boolean).length;
    const rest = (['press', 'ask', 'phrases'] as const)
        .filter(part => report[part]?.length)
        .map(part => t(`practice.${part}`, {
            count: done(report[part]), total: report[part].length
        }));
    const rows = [...questions].sort((a, b) =>
        Number(!!a.tries) - Number(!!b.tries) || (a.best ?? 0) - (b.best ?? 0));
    return (
        <div className="space-y-1">
            <p className="text-sm font-semibold">
                {t('practice.never', { count: never.length, total: questions.length })}
                <span className="font-normal text-muted-foreground">
                    {` · ${t('practice.readOn', { date: formatDate(report.utc_read_on) })}`}
                </span>
            </p>
            <table className="w-full text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                    <tr className="border-b">
                        <th scope="col" className="py-1.5">{t('practice.question')}</th>
                        <th scope="col" className="w-16 py-1.5 text-right">{t('practice.tries')}</th>
                        <th scope="col" className="w-16 py-1.5 text-right">{t('practice.best')}</th>
                        <th scope="col" className="w-24 py-1.5 text-right">{t('practice.last')}</th>
                    </tr>
                </thead>
                <tbody className="tabular-nums">
                    {rows.map(({ id, text, tries, best, last }) => (
                        <tr key={id} className="border-b last:border-0">
                            <td className={tries ? 'py-1.5 pr-2' : 'py-1.5 pr-2 font-medium'}>
                                {text}
                            </td>
                            <td className="py-1.5 text-right">{tries || '–'}</td>
                            <td className="py-1.5 text-right">{best ?? '–'}</td>
                            <td className="py-1.5 text-right text-muted-foreground">
                                {last ? formatDate(last) : '–'}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
            {rest.length > 0 && (
                <p className="pt-1 text-sm text-muted-foreground">{rest.join(' · ')}</p>
            )}
        </div>
    );
}
