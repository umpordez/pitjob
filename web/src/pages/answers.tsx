import { useState, type FormEvent } from 'react';
import { Copy, Pencil, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Field } from '@/components/field';
import { PageHeader } from '@/components/page';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useAnswers, useDeleteAnswer, useSaveAnswer } from '@/hooks/use-answers';
import { useConfirm } from '@/hooks/use-confirm';
import { copyText } from '@/lib/read-file';
import type { Answer } from '@shared/answers';

// What forms ask again and again: a click fills the question.
const COMMON = ['authorized', 'sponsorship', 'salary', 'notice', 'location', 'why'] as const;

export default function AnswersPage() {
    const { t } = useTranslation();
    const { data: answers } = useAnswers();
    // 'new', the id of the one being changed, or nothing open.
    const [editing, setEditing] = useState<string | null>(null);
    const [question, setQuestion] = useState('');

    function handleAdd(text = '') {
        setQuestion(text);
        setEditing('new');
    }

    return (
        <div className="mx-auto max-w-3xl space-y-4">
            <PageHeader title={t('answers.title')} subtitle={t('answers.subtitle')}>
                <Button size="sm" onClick={() => handleAdd()}>
                    <Plus />
                    {t('answers.add')}
                </Button>
            </PageHeader>

            {editing === 'new' && (
                <AnswerForm key={question} question={question} onClose={() => setEditing(null)} />
            )}
            {!answers && <Skeleton className="h-40" />}
            {answers && !answers.length && editing !== 'new' && (
                <div className="space-y-3 rounded-lg border border-dashed p-8 text-center text-sm">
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
            {answers?.map(answer => (editing === answer.id ? (
                <AnswerForm key={answer.id} answer={answer} onClose={() => setEditing(null)} />
            ) : (
                <AnswerCard
                    key={answer.id}
                    answer={answer}
                    onEdit={() => setEditing(answer.id)}
                />
            )))}
        </div>
    );
}

function AnswerCard({ answer, onEdit }: { answer: Answer; onEdit: () => void }) {
    const { t } = useTranslation();
    const confirm = useConfirm();
    const remove = useDeleteAnswer();

    async function handleCopy() {
        if (await copyText(answer.answer)) {
            toast.success(t('jobs.copied'));
        } else {
            toast.error(t('jobs.copyFailed'));
        }
    }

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
        <div className="rounded-lg border p-4">
            <div className="flex items-start gap-2">
                <p className="flex-1 text-sm font-medium">{answer.question}</p>
                <Button size="sm" variant="outline" onClick={handleCopy}>
                    <Copy />
                    {t('jobs.copy')}
                </Button>
                <Button size="icon" variant="ghost" title={t('common.edit')} onClick={onEdit}>
                    <Pencil />
                </Button>
                <Button
                    size="icon"
                    variant="ghost"
                    className="text-destructive"
                    title={t('common.delete')}
                    onClick={handleDelete}
                >
                    <Trash2 />
                </Button>
            </div>
            <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
                {answer.answer}
            </p>
        </div>
    );
}

// Mounts when opened, so it starts with what it was given.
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
        <form onSubmit={handleSubmit} className="space-y-3 rounded-lg border p-4">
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
