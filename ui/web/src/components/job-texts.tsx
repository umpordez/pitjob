import { useEffect, useState, type FormEvent } from 'react';
import { BookmarkPlus, Check, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { CopyButton } from '@/components/copy-button';
import { Field } from '@/components/field';
import { TellSummary } from '@/components/tells';
import { TextSize } from '@/components/text-size';
import { TrainButton } from '@/components/train-button';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useSaveAnswer } from '@/hooks/use-answers';
import { useDraft, useSaveJob } from '@/hooks/use-jobs';
import { useSeconds } from '@/hooks/use-seconds';
import type { Draft, Job, KitText } from '@shared/jobs';

const followUpOf = (sent: string | null) =>
    `a follow-up on their application, sent on ${sent} with no reply yet. `
    + 'Short: asks if there is any news and says they are still interested.';

const ROWS: Partial<Record<KitText, number>> = {
    cover: 12, pitch: 2, resume: 18, prep: 24
};

export function TextBlock({ job, kind, hasAi, main = kind === 'cover' }: {
    job: Job;
    kind: KitText;
    hasAi: boolean;
    main?: boolean;
}) {
    const { t } = useTranslation();
    const draft = useDraft();
    const save = useSaveJob();
    const saved = job.kit?.[kind] ?? '';
    const [text, setText] = useState(saved);
    const title = t(`kit.texts.${kind}`);

    useEffect(() => {
        setText(saved);
    }, [saved]);

    return (
        <section className="space-y-2 py-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <div className="min-w-48 flex-1">
                    <h3 className="font-semibold">{title}</h3>
                    <p className="text-sm text-muted-foreground">{t(`kit.hints.${kind}`)}</p>
                </div>
                {text && <CopyButton text={text} about={title} />}
                {text && kind !== 'resume' && (
                    <TrainButton about={title} text={text} jobId={job.id} />
                )}
                {kind === 'message' && job.status === 'applied' && job.applied_on && (
                    <WriteButton
                        label={t('follow.write')}
                        about={title}
                        writing={draft.isPending && !!draft.variables.question}
                        disabled={!hasAi || draft.isPending}
                        onClick={() => draft.mutate({
                            id: job.id, kind, question: followUpOf(job.applied_on)
                        })}
                    />
                )}
                <WriteButton
                    label={t(text ? 'kit.again' : 'kit.write')}
                    about={title}
                    main={main && !text}
                    writing={draft.isPending && !draft.variables.question}
                    disabled={!hasAi || draft.isPending}
                    onClick={() => draft.mutate({ id: job.id, kind, question: '' })}
                />
            </div>
            {(text || saved) && (
                <>
                    <Textarea
                        rows={ROWS[kind] ?? 6}
                        value={text}
                        aria-label={title}
                        className="text-base leading-relaxed"
                        onChange={e => setText(e.target.value)}
                        onBlur={() => {
                            if (text !== saved) {
                                save.mutate({ id: job.id, kit: { [kind]: text } });
                            }
                        }}
                    />
                    <TextSize text={text} />
                    {kind !== 'prep' && <TellSummary text={text} />}
                </>
            )}
            <DraftNotes draft={draft.data} />
        </section>
    );
}

export function QuestionBlock({ jobId, hasAi }: { jobId: string; hasAi: boolean }) {
    const { t } = useTranslation();
    const draft = useDraft();
    const keep = useSaveAnswer();
    const [question, setQuestion] = useState('');
    const [text, setText] = useState('');
    const [kept, setKept] = useState('');
    const written = `${question}\n${text}`;
    const isKept = kept === written;

    function writeAnswer(e: FormEvent) {
        e.preventDefault();
        draft.mutate({ id: jobId, kind: 'answer', question }, {
            onSuccess: data => setText(data.text)
        });
    }

    function keepAnswer() {
        keep.mutate({ question: question.trim(), answer: text.trim() }, {
            onSuccess: () => {
                setKept(written);
                toast.success(t('kit.kept'));
            }
        });
    }

    return (
        <form onSubmit={writeAnswer} className="space-y-3">
            <Field
                label={t('jobs.question')}
                value={question}
                maxLength={1000}
                onChange={e => setQuestion(e.target.value)}
            />
            <div className="flex flex-wrap gap-2">
                <WriteButton
                    submit
                    label={t(text ? 'kit.again' : 'kit.write')}
                    about={t('kit.question')}
                    writing={draft.isPending}
                    disabled={!hasAi || !question.trim()}
                />
                {text && <CopyButton text={text} about={t('jobs.draft')} />}
                {text && <TrainButton about={question} text={text} jobId={jobId} />}
                {text && (
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        title={t('kit.keepHint')}
                        disabled={keep.isPending || isKept || !question.trim()}
                        onClick={keepAnswer}
                    >
                        {isKept ? <Check /> : <BookmarkPlus />}
                        {t(isKept ? 'kit.kept' : 'kit.keep')}
                    </Button>
                )}
            </div>
            {draft.data && (
                <>
                    <Textarea
                        rows={8}
                        value={text}
                        aria-label={t('jobs.draft')}
                        className="text-base leading-relaxed"
                        onChange={e => setText(e.target.value)}
                    />
                    <TextSize text={text} />
                    <TellSummary text={text} />
                </>
            )}
            <DraftNotes draft={draft.data} />
        </form>
    );
}

function WriteButton({
    label, about, main = false, submit = false, writing, disabled = false, onClick
}: {
    label: string;
    about: string;
    main?: boolean;
    submit?: boolean;
    writing: boolean;
    disabled?: boolean;
    onClick?: () => void;
}) {
    const { t } = useTranslation();
    const seconds = useSeconds(writing);

    return (
        <Button
            type={submit ? 'submit' : 'button'}
            size="sm"
            variant={main ? 'default' : 'outline'}
            className="tabular-nums"
            aria-label={`${label}: ${about}`}
            disabled={writing || disabled}
            onClick={onClick}
        >
            <Sparkles />
            {writing ? t('kit.writing', { seconds }) : label}
        </Button>
    );
}

function DraftNotes({ draft }: { draft?: Draft }) {
    const { t } = useTranslation();
    if (!draft) {
        return null;
    }
    const { points, missing } = draft;
    return (
        <>
            {points.length > 0 && (
                <div className="border-l-2 border-primary pl-3 text-sm">
                    <p className="font-semibold">{t('kit.points')}</p>
                    <NoteList notes={points} />
                </div>
            )}
            {missing.length > 0 && (
                <div className="border-l-2 border-maybe pl-3 text-sm">
                    <p className="font-semibold">{t('kit.missing')}</p>
                    <NoteList notes={missing} />
                    <Link to="/profile" className="mt-1 inline-block text-primary hover:underline">
                        {t('kit.missingFix')}
                    </Link>
                </div>
            )}
        </>
    );
}

function NoteList({ notes }: { notes: string[] }) {
    return (
        <ul className="mt-1 space-y-0.5 text-muted-foreground">
            {notes.map(note => <li key={note}>{note}</li>)}
        </ul>
    );
}
