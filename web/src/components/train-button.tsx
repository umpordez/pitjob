import { useState, type FormEvent } from 'react';
import { Copy, Download, MessageSquareShare, Mic, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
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
import { usePracticeRequest, usePracticeSet } from '@/hooks/use-jobs';
import { useSeconds } from '@/hooks/use-seconds';
import { useSettings } from '@/hooks/use-settings';
import { cn } from '@/lib/utils';
import {
    SAYK_FILE,
    SET_PARTS,
    type PracticeSet,
    type SetPart
} from '@shared/practice';

const fileText = (set: PracticeSet) => JSON.stringify(set, null, 4);

const LINES: { [part in SetPart]: (set: PracticeSet) => string[] } = {
    questions: set => set.questions.map(one => one.text),
    words: set => set.words.map(({ text, meaning }) =>
        meaning ? `${text}: ${meaning}` : text),
    phrases: set => set.phrases.map(one => one.text),
    sprint: set => set.sprint.map(({ frames, slots: [slot = ''] }) =>
        frames.map(frame => frame.replace('{x}', slot)).join(' ')),
    mistakes: set => set.mistakes.map(({ wrong, right }) => `${wrong} → ${right}`),
    sounds: set => set.sounds.map(({ word, sayLike }) => `${word} (${sayLike})`)
};

const keyOf = (part: SetPart, at: number) => `${part}-${at}`;

function without(set: PracticeSet, out: string[]): PracticeSet {
    const kept = (part: SetPart) => (_one: unknown, at: number) =>
        !out.includes(keyOf(part, at));
    return {
        ...set,
        questions: set.questions.filter(kept('questions')),
        words: set.words.filter(kept('words')),
        phrases: set.phrases.filter(kept('phrases')),
        sprint: set.sprint.filter(kept('sprint')),
        mistakes: set.mistakes.filter(kept('mistakes')),
        sounds: set.sounds.filter(kept('sounds'))
    };
}

function download(set: PracticeSet) {
    const url = URL.createObjectURL(
        new Blob([fileText(set)], { type: 'application/octet-stream' })
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `sayk-${set.id}${SAYK_FILE}`;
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
    const make = usePracticeSet();
    const request = usePracticeRequest();
    const copy = useCopy();
    const seconds = useSeconds(make.isPending);
    const [want, setWant] = useState('');
    const [parts, setParts] = useState<SetPart[]>([...SET_PARTS]);
    const [requested, setRequested] = useState(false);
    const set = make.data?.set;
    const hasAi = settings?.provider !== 'none';
    const input = { want: want.trim() || about, text, job_id: jobId, parts };

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        if (hasAi) {
            make.mutate(input);
        } else {
            void handleRequest();
        }
    }

    async function handleRequest() {
        setRequested(await copy(
            request.mutateAsync(input).then(made => made.text)
        ));
    }

    function toggle(part: SetPart) {
        setParts(parts.includes(part)
            ? parts.filter(one => one !== part)
            : [...parts, part]);
    }

    return (
        <DialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto">
            <DialogHeader>
                <DialogTitle className="pr-6 leading-snug">
                    {set ? set.title : t('train.title')}
                </DialogTitle>
                <DialogDescription>
                    {set ? t('train.ready') : t(hasAi ? 'train.hint' : 'train.hintNoAi', { about })}
                </DialogDescription>
            </DialogHeader>
            {set ? (
                <MadeSet set={set} />
            ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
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
                        {SET_PARTS.map(part => (
                            <button
                                key={part}
                                type="button"
                                aria-pressed={parts.includes(part)}
                                onClick={() => toggle(part)}
                                className={cn(
                                    'h-9 rounded-md border px-3 text-sm',
                                    parts.includes(part)
                                        ? 'border-primary bg-primary/10 font-medium text-primary'
                                        : 'hover:bg-accent'
                                )}
                            >
                                {t(`train.parts.${part}`)}
                            </button>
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
                            onClick={hasAi ? () => void handleRequest() : undefined}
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

function MadeSet({ set }: { set: PracticeSet }) {
    const { t } = useTranslation();
    const copy = useCopy();
    const [out, setOut] = useState<string[]>([]);
    const chosen = without(set, out);
    const isEmpty = SET_PARTS.every(part => !chosen[part].length);

    function toggle(key: string) {
        setOut(out.includes(key) ? out.filter(one => one !== key) : [...out, key]);
    }

    return (
        <div className="min-w-0 space-y-4">
            <div className="divide-y rounded-md border">
                {SET_PARTS.filter(part => set[part].length).map(part => (
                    <details key={part} className="px-3 py-2">
                        <summary className="cursor-pointer text-sm marker:text-primary">
                            {t(`train.parts.${part}`)}
                            <span className="tabular-nums text-muted-foreground">
                                {` ${chosen[part].length}/${set[part].length}`}
                            </span>
                        </summary>
                        <ul className="space-y-2 pt-2">
                            {LINES[part](set).map((line, at) => (
                                <li key={keyOf(part, at)}>
                                    <label className="flex items-start gap-3 text-sm">
                                        <input
                                            type="checkbox"
                                            className="mt-0.5 h-4 w-4 shrink-0"
                                            checked={!out.includes(keyOf(part, at))}
                                            onChange={() => toggle(keyOf(part, at))}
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
