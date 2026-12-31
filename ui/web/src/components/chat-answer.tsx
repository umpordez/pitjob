import { Check, ChevronRight, Copy, PencilLine, Sparkles, TriangleAlert } from 'lucide-react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Markdown } from '@/components/markdown';
import { Tag } from '@/components/page';
import { Button } from '@/components/ui/button';
import { useAssistant, type Doing, type Run } from '@/hooks/use-assistant';
import { useCopy } from '@/hooks/use-copy';
import { useSeconds } from '@/hooks/use-seconds';
import type { Messages } from '@/i18n';
import { parseBlocks, plainText } from '@/lib/markdown';
import { cn } from '@/lib/utils';
import type { ChatMessage, ChatStep } from '@shared/chat';
import type { ErrorCode } from '@shared/errors';

export function Answer({ message, onFollow }: { message: ChatMessage; onFollow: () => void }) {
    const { t } = useTranslation();
    const copy = useCopy();
    const hasText = parseBlocks(message.text).some(({ type }) => type === 'code');
    const changed = message.steps.filter(step => step.ok && step.changed).length;
    return (
        <div className="space-y-2">
            {message.steps.length > 0 ? (
                <details className="group">
                    <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
                        <By />
                        <span className="inline-flex items-center gap-1">
                            {t('chat.steps', { count: message.steps.length })}
                            <ChevronRight className="h-3.5 w-3.5 transition-transform group-open:rotate-90" />
                        </span>
                        {changed > 0 && (
                            <Tag tone="action">
                                <PencilLine className="h-3 w-3" />
                                {t('chat.changed', { count: changed })}
                            </Tag>
                        )}
                    </summary>
                    <div className="mt-2 border-l-2 pl-3">
                        <Steps steps={message.steps} />
                    </div>
                </details>
            ) : <By />}
            <Markdown text={message.text} onFollow={onFollow} />
            {!hasText && (
                <Button
                    size="sm"
                    variant="ghost"
                    className="-ml-2 h-7 px-2 text-muted-foreground"
                    onClick={() => void copy(plainText(message.text))}
                >
                    <Copy />
                    {t('jobs.copy')}
                </Button>
            )}
        </div>
    );
}

function By() {
    const { t } = useTranslation();
    return (
        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
            <Sparkles className="h-4 w-4" />
            {t('chat.assistant')}
        </span>
    );
}

function stepText(t: TFunction, { tool, detail, label }: ChatStep): string {
    if (label) {
        return label;
    }
    const text = t(`chat.did.${tool as keyof Messages['chat']['did']}`, { defaultValue: tool });
    return detail ? `${text}: ${detail}` : text;
}

function doingText(t: TFunction, { tool, detail }: Doing): string {
    const text = t(`chat.doing.${tool as keyof Messages['chat']['doing']}`, { defaultValue: '' });
    return text
        ? [text, detail].filter(Boolean).join(': ')
        : stepText(t, { tool, detail, ok: true, changed: false });
}

const STEP_LOOKS = {
    failed: { icon: TriangleAlert, color: 'text-maybe', text: 'chat.stepFailed' },
    changed: { icon: PencilLine, color: 'text-primary', text: 'chat.stepChanged' },
    read: { icon: Check, color: 'text-muted-foreground', text: undefined }
} as const;

function outcomeOf(step: ChatStep): keyof typeof STEP_LOOKS {
    if (!step.ok) {
        return 'failed';
    }
    return step.changed ? 'changed' : 'read';
}

function Steps({ steps }: { steps: ChatStep[] }) {
    const { t } = useTranslation();
    return (
        <ul className="space-y-1 text-sm text-muted-foreground">
            {steps.map((step, at) => {
                const { icon: Icon, color, text } = STEP_LOOKS[outcomeOf(step)];
                const hint = text && t(text);
                return (
                    <li key={at} title={hint} className="flex items-start gap-2">
                        <Icon aria-label={hint} className={cn('mt-0.5 h-3.5 w-3.5 shrink-0', color)} />
                        <span className={cn('min-w-0 break-words', step.changed && 'text-foreground')}>
                            {stepText(t, step)}
                        </span>
                    </li>
                );
            })}
        </ul>
    );
}

export function Progress({ run }: { run: Run }) {
    const { t } = useTranslation();
    const seconds = useSeconds(run.state === 'working');
    return (
        <div className="space-y-2">
            <By />
            <Steps steps={run.steps} />
            {run.state === 'working' && (
                <p role="status" className="flex items-center gap-2 text-sm">
                    <span className="mx-[3px] h-2 w-2 shrink-0 animate-pulse rounded-full bg-primary" />
                    <span className="min-w-0 break-words">{run.doing ? doingText(t, run.doing) : t('chat.sending')}</span>
                    <span aria-hidden className="shrink-0 tabular-nums text-muted-foreground">
                        {t('chat.seconds', { seconds })}
                    </span>
                </p>
            )}
            {run.state === 'stopped' && (
                <p className="text-sm text-muted-foreground">
                    {t(run.steps.some(step => step.changed)
                        ? 'chat.stoppedChanged'
                        : 'chat.stopped')}
                </p>
            )}
            {run.error && (
                <div role="alert" className="space-y-2 border-l-2 border-blocker pl-3">
                    <p>{t(`errors.${run.error.code as ErrorCode}`)}</p>
                    {run.error.code === 'noAi' && <ToSettings />}
                    {run.error.code !== 'noAi' && run.error.detail && (
                        <p className="break-words text-sm text-muted-foreground">
                            {run.error.detail}
                        </p>
                    )}
                </div>
            )}
        </div>
    );
}

export function ToSettings() {
    const { t } = useTranslation();
    const { setOpen } = useAssistant();
    return (
        <Button asChild size="sm" variant="outline">
            <Link to="/settings" onClick={() => setOpen(false)}>{t('chat.toSettings')}</Link>
        </Button>
    );
}
