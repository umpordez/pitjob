import { useState, type FormEvent } from 'react';
import { Copy, Download, Mic, Sparkles } from 'lucide-react';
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
import { usePracticeSet } from '@/hooks/use-jobs';
import { useSeconds } from '@/hooks/use-seconds';
import { cn } from '@/lib/utils';
import {
    PACK_FILE,
    SET_PARTS,
    type PracticeSet,
    type SetPart
} from '@shared/practice';

const fileText = (set: PracticeSet) => JSON.stringify(set, null, 4);

function download(set: PracticeSet) {
    const url = URL.createObjectURL(
        new Blob([fileText(set)], { type: 'application/octet-stream' })
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `${set.id}${PACK_FILE}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function TrainButton({ about, text = '', jobId = null, quiet = false }: {
    about: string;
    text?: string;
    jobId?: string | null;
    quiet?: boolean;
}) {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <Button
                type="button"
                size="sm"
                variant={quiet ? 'ghost' : 'outline'}
                title={quiet ? t('train.open') : undefined}
                aria-label={`${t('train.open')}: ${about}`}
                onClick={() => setOpen(true)}
            >
                <Mic />
                {!quiet && t('train.open')}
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
    const make = usePracticeSet();
    const copy = useCopy();
    const seconds = useSeconds(make.isPending);
    const [want, setWant] = useState('');
    const [parts, setParts] = useState<SetPart[]>([...SET_PARTS]);
    const set = make.data?.set;

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        make.mutate({ want: want.trim() || about, text, job_id: jobId, parts });
    }

    function toggle(part: SetPart) {
        setParts(parts.includes(part)
            ? parts.filter(one => one !== part)
            : [...parts, part]);
    }

    return (
        <DialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto">
            <DialogHeader>
                <DialogTitle>{set ? set.title : t('train.title')}</DialogTitle>
                <DialogDescription>
                    {t(set ? 'train.ready' : 'train.hint', { about })}
                </DialogDescription>
            </DialogHeader>
            {set ? (
                <div className="space-y-4">
                    <p className="text-sm text-muted-foreground">
                        {SET_PARTS.filter(part => set[part].length)
                            .map(part => `${t(`train.parts.${part}`)}: ${set[part].length}`)
                            .join(' · ')}
                    </p>
                    <div className="flex flex-wrap gap-2">
                        <Button type="button" size="sm" onClick={() => download(set)}>
                            <Download />
                            {t('practice.download')}
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void copy(fileText(set))}
                        >
                            <Copy />
                            {t('train.copy')}
                        </Button>
                    </div>
                </div>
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
                    <Button
                        type="submit"
                        size="sm"
                        className="tabular-nums"
                        disabled={make.isPending || !parts.length}
                    >
                        <Sparkles />
                        {make.isPending ? t('kit.writing', { seconds }) : t('train.make')}
                    </Button>
                </form>
            )}
        </DialogContent>
    );
}
