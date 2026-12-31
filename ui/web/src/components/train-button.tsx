import { useState, type FormEvent } from 'react';
import { Copy, Download, MessageSquareShare, Mic, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Choice } from '@/components/choices';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useCopy } from '@/hooks/use-copy';
import { usePracticeRequest, useTraining } from '@/hooks/use-jobs';
import { useSeconds } from '@/hooks/use-seconds';
import { useSettings } from '@/hooks/use-settings';
import {
    SAYK_EXTENSION,
    TRAINING_PARTS,
    type Training,
    type TrainingPart
} from '@shared/sayk';

const fileText = (training: Training) => JSON.stringify(training, null, 4);

const LINES: Record<TrainingPart, (training: Training) => string[]> = {
    questions: training => training.questions.map(one => one.text),
    words: training => training.words.map(({ text, meaning }) =>
        meaning ? `${text}: ${meaning}` : text),
    phrases: training => training.phrases.map(one => one.text),
    sprint: training => training.sprint.map(({ frames, slots: [slot = ''] }) =>
        frames.map(frame => frame.replace('{x}', slot)).join(' ')),
    mistakes: training => training.mistakes.map(({ wrong, right }) => `${wrong} → ${right}`),
    sounds: training => training.sounds.map(({ word, sayLike }) => `${word} (${sayLike})`)
};

const keyOf = (part: TrainingPart, at: number) => `${part}-${at}`;

const toggled = <T,>(list: T[], one: T): T[] =>
    list.includes(one) ? list.filter(other => other !== one) : [...list, one];

function without(training: Training, out: string[]): Training {
    const kept = (part: TrainingPart) => (_one: unknown, at: number) =>
        !out.includes(keyOf(part, at));
    return {
        ...training,
        questions: training.questions.filter(kept('questions')),
        words: training.words.filter(kept('words')),
        phrases: training.phrases.filter(kept('phrases')),
        sprint: training.sprint.filter(kept('sprint')),
        mistakes: training.mistakes.filter(kept('mistakes')),
        sounds: training.sounds.filter(kept('sounds'))
    };
}

function download(training: Training) {
    const url = URL.createObjectURL(
        new Blob([fileText(training)], { type: 'application/octet-stream' })
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `sayk-${training.id}${SAYK_EXTENSION}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function TrainButton({ about, text = '', jobId = null, label, quiet = false }: {
    about: string;
    text?: string;
    jobId?: string | null;
    label?: string;
    quiet?: boolean;
}) {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    const name = label ?? t('train.open');
    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <Button
                type="button"
                size="sm"
                variant={quiet ? 'ghost' : 'outline'}
                title={quiet ? name : undefined}
                aria-label={`${name}: ${about}`}
                onClick={() => setOpen(true)}
            >
                <Mic />
                {!quiet && name}
            </Button>
            {open && <TrainDialog about={about} text={text} jobId={jobId} />}
        </Dialog>
    );
}

function TrainDialog({ about, text, jobId }: {
    about: string;
    text: string;
    jobId: string | null;
}) {
    const { t } = useTranslation();
    const { data: settings } = useSettings();
    const make = useTraining();
    const request = usePracticeRequest();
    const copy = useCopy();
    const seconds = useSeconds(make.isPending);
    const [want, setWant] = useState('');
    const [parts, setParts] = useState<TrainingPart[]>([...TRAINING_PARTS]);
    const [requested, setRequested] = useState(false);
    const training = make.data?.training;
    const hasAi = settings?.provider !== 'none';
    const hint = hasAi ? 'train.hint' : 'train.hintNoAi';
    const input = { want: want.trim() || about, text, job_id: jobId, parts };

    function makeTraining(e: FormEvent) {
        e.preventDefault();
        if (hasAi) {
            make.mutate(input);
            return;
        }
        void copyRequest();
    }

    async function copyRequest() {
        setRequested(await copy(
            request.mutateAsync(input).then(made => made.text)
        ));
    }

    return (
        <DialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto">
            <DialogHeader>
                <DialogTitle className="pr-6 leading-snug">
                    {training ? training.title : t('train.title')}
                </DialogTitle>
                <DialogDescription>
                    {training ? t('train.ready') : t(hint, { about })}
                </DialogDescription>
            </DialogHeader>
            {training ? (
                <MadeTraining training={training} />
            ) : (
                <form onSubmit={makeTraining} className="space-y-4">
                    <div className="space-y-2">
                        <Label htmlFor="train-want">{t('train.want')}</Label>
                        <Textarea
                            id="train-want"
                            rows={2}
                            value={want}
                            maxLength={2000}
                            placeholder={t('train.wantHint')}
                            onChange={e => setWant(e.target.value)}
                        />
                    </div>
                    <div
                        role="group"
                        aria-label={t('train.include')}
                        className="flex flex-wrap gap-2"
                    >
                        {TRAINING_PARTS.map(part => (
                            <Choice
                                key={part}
                                picked={parts.includes(part)}
                                onClick={() => setParts(toggled(parts, part))}
                            >
                                {t(`train.parts.${part}`)}
                            </Choice>
                        ))}
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {hasAi && (
                            <Button
                                type="submit"
                                size="sm"
                                className="tabular-nums"
                                disabled={make.isPending || !parts.length}
                            >
                                <Sparkles />
                                {make.isPending
                                    ? t('kit.writing', { seconds })
                                    : t('train.make')}
                            </Button>
                        )}
                        <Button
                            type={hasAi ? 'button' : 'submit'}
                            size="sm"
                            variant={hasAi ? 'outline' : 'default'}
                            disabled={request.isPending || !parts.length}
                            onClick={hasAi ? () => void copyRequest() : undefined}
                        >
                            <MessageSquareShare />
                            {t('train.request')}
                        </Button>
                    </div>
                    <p role="status" className="text-sm text-muted-foreground">
                        {t(requested ? 'train.requested' : 'train.requestHint')}
                    </p>
                </form>
            )}
        </DialogContent>
    );
}

function MadeTraining({ training }: { training: Training }) {
    const { t } = useTranslation();
    const copy = useCopy();
    const [out, setOut] = useState<string[]>([]);
    const chosen = without(training, out);
    const isEmpty = TRAINING_PARTS.every(part => !chosen[part].length);

    return (
        <div className="min-w-0 space-y-4">
            <div className="divide-y rounded-md border">
                {TRAINING_PARTS.filter(part => training[part].length).map(part => (
                    <details key={part} className="px-3 py-2">
                        <summary className="cursor-pointer text-sm marker:text-primary">
                            {t(`train.parts.${part}`)}
                            <span className="tabular-nums text-muted-foreground">
                                {` ${chosen[part].length}/${training[part].length}`}
                            </span>
                        </summary>
                        <ul className="space-y-2 pt-2">
                            {LINES[part](training).map((line, at) => (
                                <li key={keyOf(part, at)}>
                                    <label className="flex items-start gap-3 text-sm">
                                        <input
                                            type="checkbox"
                                            className="mt-0.5 h-4 w-4 shrink-0"
                                            checked={!out.includes(keyOf(part, at))}
                                            onChange={() => setOut(toggled(out, keyOf(part, at)))}
                                        />
                                        <span className="min-w-0 break-words">{line}</span>
                                    </label>
                                </li>
                            ))}
                        </ul>
                    </details>
                ))}
            </div>
            <div className="flex flex-wrap gap-2">
                <Button
                    type="button"
                    size="sm"
                    disabled={isEmpty}
                    onClick={() => download(chosen)}
                >
                    <Download />
                    {t('practice.download')}
                </Button>
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isEmpty}
                    onClick={() => void copy(fileText(chosen))}
                >
                    <Copy />
                    {t('train.copy')}
                </Button>
            </div>
        </div>
    );
}
