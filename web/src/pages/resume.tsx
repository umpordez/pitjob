import { useRef, useState } from 'react';
import { Check, Sparkles, Undo2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { PageHeader, Section } from '@/components/page';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
    useProfile,
    useReviewResume,
    useRewriteResume,
    useSaveProfile
} from '@/hooks/use-profile';
import { useSettings } from '@/hooks/use-settings';
import { cn } from '@/lib/utils';
import {
    REWRITES,
    SEVERITIES,
    type Finding,
    type Report,
    type Severity
} from '@shared/review';
import { findTells, TELL_KINDS, tellLevel, type Tell } from '@shared/tells';

const SEVERITY_COLORS: Record<Severity, string> = {
    high: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
    medium: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
    low: 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300'
};

export default function ResumePage() {
    const { t } = useTranslation();
    const { data: profile } = useProfile();
    return (
        <div className="space-y-4">
            <PageHeader title={t('resume.title')} subtitle={t('resume.subtitle')} />
            {profile ? <Workbench saved={profile.resume} /> : <Skeleton className="h-96" />}
        </div>
    );
}

// Mounts once the profile is here, so the copy starts as the saved resume.
function Workbench({ saved }: { saved: string }) {
    const { t } = useTranslation();
    const textarea = useRef<HTMLTextAreaElement>(null);
    const { data: settings } = useSettings();
    const save = useSaveProfile();
    const review = useReviewResume();
    const rewrite = useRewriteResume();
    const [text, setText] = useState(saved);
    // A rewrite waits here until the person takes it or throws it away.
    const [proposed, setProposed] = useState<string | null>(null);
    const [added, setAdded] = useState<string[]>([]);
    const [reports, setReports] = useState<Report[]>([]);

    const tells = findTells(text);
    const hasAi = !!settings && settings.provider !== 'none';
    const canAsk = hasAi && !!text.trim();

    function handleSelect({ index, quote }: Tell) {
        const element = textarea.current;
        if (!element) {
            return;
        }
        element.setSelectionRange(index, index + quote.length);
        // Chrome only scrolls to the selection when focus comes back.
        element.blur();
        element.focus();
    }

    function removeFinding(report: Report, finding: Finding) {
        setReports(current => current.map(other => (
            other.reviewer === report.reviewer
                ? { ...other, findings: other.findings.filter(f => f !== finding) }
                : other
        )));
    }

    function handleApply(report: Report, finding: Finding) {
        // A function as the replacement: "$1" in a fix stays as written.
        setText(current => current.replace(finding.quote, () => finding.fix));
        removeFinding(report, finding);
    }

    return (
        <div className="grid items-start gap-4 lg:grid-cols-2">
            <div className="space-y-3">
                <Textarea
                    ref={textarea}
                    rows={28}
                    className="font-mono text-xs md:text-xs"
                    aria-label={t('resume.text')}
                    value={text}
                    onChange={e => setText(e.target.value)}
                />
                <div className="flex flex-wrap gap-2">
                    <Button
                        size="sm"
                        disabled={text === saved || save.isPending}
                        onClick={() => save.mutate({ resume: text }, {
                            onSuccess: () => toast.success(t('resume.saved'))
                        })}
                    >
                        {t(save.isPending ? 'common.saving' : 'resume.save')}
                    </Button>
                    <Button
                        size="sm"
                        variant="outline"
                        disabled={text === saved}
                        onClick={() => setText(saved)}
                    >
                        <Undo2 />
                        {t('resume.revert')}
                    </Button>
                    {REWRITES.map(mode => (
                        <Button
                            key={mode}
                            size="sm"
                            variant="outline"
                            className={cn(mode === REWRITES[0] && 'ml-auto')}
                            disabled={!canAsk || rewrite.isPending}
                            onClick={() => rewrite.mutate({ resume: text, mode }, {
                                onSuccess: rewritten => {
                                    setProposed(rewritten.text);
                                    setAdded(rewritten.added);
                                }
                            })}
                        >
                            <Sparkles />
                            {rewrite.isPending && rewrite.variables.mode === mode
                                ? t('resume.rewriting')
                                : t(`rewrites.${mode}`)}
                        </Button>
                    ))}
                </div>
                {settings && !hasAi && (
                    <p className="text-xs text-muted-foreground">{t('resume.noAi')}</p>
                )}

                {proposed !== null && (
                    <Section
                        title={t('resume.proposed')}
                        subtitle={t('resume.proposedHint')}
                        action={(
                            <span className="text-xs tabular-nums text-muted-foreground">
                                {t('resume.tellsChange', {
                                    before: tells.length, after: findTells(proposed).length
                                })}
                            </span>
                        )}
                    >
                        <div className="space-y-3 p-3">
                            {added.length > 0 && (
                                <div className="rounded-md border border-amber-500/50 bg-amber-500/10 p-3 text-sm">
                                    <p className="font-medium">{t('resume.added')}</p>
                                    <p className="mt-1 font-mono text-xs">{added.join(', ')}</p>
                                </div>
                            )}
                            <Textarea
                                readOnly
                                rows={20}
                                className="font-mono text-xs md:text-xs"
                                aria-label={t('resume.proposed')}
                                value={proposed}
                            />
                            <div className="flex gap-2">
                                <Button
                                    size="sm"
                                    onClick={() => {
                                        setText(proposed);
                                        setProposed(null);
                                    }}
                                >
                                    <Check />
                                    {t('resume.use')}
                                </Button>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setProposed(null)}
                                >
                                    <X />
                                    {t('resume.discard')}
                                </Button>
                            </div>
                        </div>
                    </Section>
                )}
            </div>

            <div className="space-y-4">
                <Section
                    title={t('resume.tells')}
                    subtitle={t('resume.tellsHint')}
                    action={(
                        <span className="text-sm tabular-nums text-muted-foreground">
                            {t(`tellLevels.${tellLevel(text, tells)}`)}
                            {tells.length > 0 && ` · ${tells.length}`}
                        </span>
                    )}
                >
                    <div className="space-y-4 p-4">
                        {!tells.length && (
                            <p className="text-sm text-muted-foreground">{t('resume.noTells')}</p>
                        )}
                        {TELL_KINDS.map(kind => {
                            const found = tells.filter(tell => tell.kind === kind);
                            return found.length > 0 && (
                                <div
                                    key={kind}
                                    className={cn('space-y-1', kind === 'weak' && 'opacity-60')}
                                >
                                    <p className="text-sm font-medium">
                                        {t(`tellKinds.${kind}`)}
                                        <span className="ml-2 tabular-nums text-muted-foreground">
                                            {found.length}
                                        </span>
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                        {t(`tellHints.${kind}`)}
                                    </p>
                                    {found.map(tell => (
                                        <button
                                            key={tell.index}
                                            type="button"
                                            onClick={() => handleSelect(tell)}
                                            className="block w-full rounded-md px-2 py-1 text-left text-xs hover:bg-muted"
                                        >
                                            <TellLine tell={tell} text={text} />
                                        </button>
                                    ))}
                                </div>
                            );
                        })}
                    </div>
                </Section>

                <Section
                    title={t('resume.review')}
                    subtitle={t('resume.reviewHint')}
                    action={(
                        <Button
                            size="sm"
                            disabled={!canAsk || review.isPending}
                            onClick={() => review.mutate(text, {
                                onSuccess: found => setReports(found.reports)
                            })}
                        >
                            <Sparkles />
                            {t(review.isPending ? 'resume.reviewing' : 'resume.review')}
                        </Button>
                    )}
                >
                    <div className="space-y-4 p-4">
                        {review.isPending && <Skeleton className="h-32" />}
                        {!review.isPending && reports.map(report => (
                            <ReportCard
                                key={report.reviewer}
                                report={report}
                                text={text}
                                onApply={finding => handleApply(report, finding)}
                                onDismiss={finding => removeFinding(report, finding)}
                            />
                        ))}
                    </div>
                </Section>
            </div>
        </div>
    );
}

/** The line of a tell, with the tell itself marked. */
function TellLine({ tell, text }: { tell: Tell; text: string }) {
    // Where the line starts in the text, to find the quote inside it.
    const lineStart = text.lastIndexOf('\n', tell.index - 1) + 1;
    const indent = text.slice(lineStart).length - text.slice(lineStart).trimStart().length;
    const at = tell.index - lineStart - indent;
    return (
        <>
            {tell.line.slice(0, at)}
            <mark className="rounded bg-amber-200/60 px-0.5 text-inherit dark:bg-amber-900/50">
                {tell.quote}
            </mark>
            {tell.line.slice(at + tell.quote.length)}
        </>
    );
}

function ReportCard({ report, text, onApply, onDismiss }: {
    report: Report;
    text: string;
    onApply: (finding: Finding) => void;
    onDismiss: (finding: Finding) => void;
}) {
    const { t } = useTranslation();
    const findings = [...report.findings].sort((a, b) => (
        SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity)
    ));

    return (
        <div className="rounded-md border">
            <div className="flex items-start gap-3 border-b p-3">
                <div className="flex-1">
                    <p className="text-sm font-semibold">{t(`reviewers.${report.reviewer}`)}</p>
                    <p className="text-xs text-muted-foreground">
                        {t(`reviewerHints.${report.reviewer}`)}
                    </p>
                </div>
                {report.score !== null && (
                    <span className="text-lg font-semibold tabular-nums">{report.score}</span>
                )}
            </div>
            {report.error && <p className="p-3 text-sm text-destructive">{report.error}</p>}
            {report.summary && <p className="p-3 text-sm">{report.summary}</p>}
            {!report.error && !findings.length && (
                <p className="px-3 pb-3 text-xs text-muted-foreground">{t('resume.noFindings')}</p>
            )}
            {findings.map((finding, index) => {
                const present = !!finding.quote && text.includes(finding.quote);
                return (
                    <div key={index} className="space-y-2 border-t p-3 text-sm">
                        <div className="flex items-start gap-2">
                            <span
                                className={cn(
                                    'shrink-0 rounded-full px-2 py-0.5 text-xs font-medium',
                                    SEVERITY_COLORS[finding.severity]
                                )}
                            >
                                {t(`severity.${finding.severity}`)}
                            </span>
                            <p className="flex-1">{finding.problem}</p>
                        </div>
                        {finding.quote && (
                            <p className="whitespace-pre-wrap border-l-2 pl-2 font-mono text-xs text-muted-foreground">
                                {finding.quote}
                            </p>
                        )}
                        {finding.fix && (
                            <div>
                                <p className="text-xs font-medium text-muted-foreground">
                                    {t(finding.quote ? 'resume.write' : 'resume.advice')}
                                </p>
                                <p className="whitespace-pre-wrap font-mono text-xs">{finding.fix}</p>
                            </div>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                            {finding.quote && finding.fix && (
                                <Button
                                    size="sm"
                                    disabled={!present}
                                    onClick={() => onApply(finding)}
                                >
                                    <Check />
                                    {t('resume.apply')}
                                </Button>
                            )}
                            <Button size="sm" variant="outline" onClick={() => onDismiss(finding)}>
                                {t('resume.dismiss')}
                            </Button>
                            {finding.quote && finding.fix && !present && (
                                <span className="text-xs text-muted-foreground">
                                    {t('resume.gone')}
                                </span>
                            )}
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
