import { useState, type FormEvent } from 'react';
import { Copy, Pencil, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Field } from '@/components/field';
import { PageHeader } from '@/components/page';
import { TrainButton } from '@/components/train-button';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useAnswers, useDeleteAnswer, useSaveAnswer } from '@/hooks/use-answers';
import { useConfirm } from '@/hooks/use-confirm';
import { useCopy } from '@/hooks/use-copy';
import { useSettings } from '@/hooks/use-settings';
import type { Answer } from '@shared/answers';

const COMMON = ['authorized', 'sponsorship', 'salary', 'notice', 'location', 'why'] as const;

export default function AnswersPage() {
    const { t } = useTranslation();
    const { data: answers } = useAnswers();
    const { data: settings } = useSettings();
    const [editing, setEditing] = useState<string | null>(null);
    const [question, setQuestion] = useState('');

    function handleAdd(text = '') {
        setQuestion(text);
        setEditing('new');
    }

    return (
        <div className="space-y-4">
            <PageHeader title={t('answers.title')} subtitle={t('answers.subtitle')}>
                {!!answers?.length && settings && settings.provider !== 'none' && (
                    <TrainButton about={t('answers.title')} />
                )}
                <Button size="sm" onClick={() => handleAdd()}>
                    <Plus />
                    {t('answers.add')}
                </Button>
            </PageHeader>

            {editing === 'new' && (
                <div className="rounded-lg border bg-card p-4">
                    <AnswerForm
                        key={question}
                        question={question}
                        onClose={() => setEditing(null)}
                    />
                </div>
            )}
            {!answers && <Skeleton className="h-40" />}
            {answers && !answers.length && editing !== 'new' && (
                <div className="space-y-3 py-8 text-center">
                    <p className="font-medium">{t('answers.empty')}</p>
                    <p className="text-muted-foreground">{t('answers.emptyBody')}</p>
                    <div className="flex flex-wrap justify-center gap-2">
                        {COMMON.map(key => (
                            <Button
                                key={key}
                                size="sm"
                                variant="outline"
                                onClick={() => handleAdd(t(`answers.common.${key}`))}
                            >
                                {t(`answers.common.${key}`)}
                            </Button>
                        ))}
                    </div>
                </div>
            )}
            {!!answers?.length && (
                <ul className="grid items-start gap-4 xl:grid-cols-2">
                    {answers.map(answer => (
                        <li key={answer.id} className="rounded-lg border bg-card p-4">
                            {editing === answer.id
                                ? <AnswerForm answer={answer} onClose={() => setEditing(null)} />
                                : (
                                    <AnswerRow
                                        answer={answer}
                                        onEdit={() => setEditing(answer.id)}
                                    />
                                )}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

function AnswerRow({ answer, onEdit }: { answer: Answer; onEdit: () => void }) {
    const { t } = useTranslation();
    const confirm = useConfirm();
    const copy = useCopy();
    const remove = useDeleteAnswer();

    async function handleDelete() {
        const ok = await confirm({
            title: t('answers.deleteTitle'),
            description: answer.question,
            confirmLabel: t('common.delete'),
            variant: 'destructive'
        });
        if (ok) {
            remove.mutate(answer.id);
        }
    }

    return (
        <div className="flex flex-wrap gap-x-4 gap-y-2 sm:flex-nowrap">
            <div className="min-w-0 basis-full sm:flex-1">
                <p className="text-sm font-medium">{answer.question}</p>
                <p className="mt-1 whitespace-pre-wrap break-words text-sm text-muted-foreground">
                    {answer.answer}
                </p>
            </div>
            <div className="flex shrink-0 items-start gap-1">
                <Button
                    size="sm"
                    variant="ghost"
                    className="mr-1 bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground"
                    onClick={() => void copy(answer.answer)}
                >
                    <Copy />
                    {t('jobs.copy')}
                </Button>
                <Button
                    size="icon"
                    variant="ghost"
                    className="h-9 w-9 text-muted-foreground"
                    title={t('common.edit')}
                    onClick={onEdit}
                >
                    <Pencil />
                </Button>
                <Button
                    size="icon"
                    variant="ghost"
                    className="h-9 w-9 text-muted-foreground hover:text-destructive"
                    title={t('common.delete')}
                    onClick={() => void handleDelete()}
                >
                    <Trash2 />
                </Button>
            </div>
        </div>
    );
}

function AnswerForm({ answer, question = '', onClose }: {
    answer?: Answer;
    question?: string;
    onClose: () => void;
}) {
    const { t } = useTranslation();
    const save = useSaveAnswer();
    const [values, setValues] = useState({
        question: answer?.question ?? question, answer: answer?.answer ?? ''
    });

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        save.mutate({ id: answer?.id, ...values }, { onSuccess: onClose });
    }

    return (
        <form onSubmit={handleSubmit} className="space-y-3">
            <Field
                label={t('answers.question')}
                value={values.question}
                onChange={e => setValues({ ...values, question: e.target.value })}
                maxLength={1000}
                required
                autoFocus={!values.question}
            />
            <Textarea
                rows={4}
                aria-label={t('answers.answer')}
                placeholder={t('answers.answerHint')}
                value={values.answer}
                onChange={e => setValues({ ...values, answer: e.target.value })}
                maxLength={10_000}
                required
                autoFocus={!!values.question}
            />
            <div className="flex gap-2">
                <Button type="submit" size="sm" disabled={save.isPending}>
                    {t(save.isPending ? 'common.saving' : 'common.save')}
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={onClose}>
                    {t('common.cancel')}
                </Button>
            </div>
        </form>
    );
}
