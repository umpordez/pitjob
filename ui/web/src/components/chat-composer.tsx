import { useEffect, useRef, type FormEvent, type KeyboardEvent } from 'react';
import { ArrowUp, Square, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { useAssistant } from '@/hooks/use-assistant';
import type { Job } from '@shared/jobs';
import type { Settings } from '@shared/settings';

export function Composer({ job, settings }: { job?: Job; settings?: Settings }) {
    const { t } = useTranslation();
    const { run, draft, setDraft, excludeJob, send, stop } = useAssistant();
    const working = run?.state === 'working';
    const text = draft.trim();
    const box = useRef<HTMLTextAreaElement>(null);

    useEffect(() => {
        if (working) {
            box.current?.focus();
        }
    }, [working]);

    function sendDraft(e?: FormEvent) {
        e?.preventDefault();
        if (text && !working) {
            void send(text, job?.id);
        }
    }

    function sendOnEnter(e: KeyboardEvent) {
        if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            sendDraft();
        }
    }

    return (
        <form onSubmit={sendDraft} className="border-t px-4 py-3">
            <div className="mx-auto max-w-2xl space-y-2">
                {job && (
                    <p className="flex">
                        <span className="inline-flex min-w-0 items-center gap-1.5 rounded-sm bg-primary/10 px-2 py-0.5 text-sm text-primary">
                            <span className="truncate" title={job.title}>
                                {t('chat.about', { title: job.title })}
                            </span>
                            <button
                                type="button"
                                aria-label={t('chat.leaveOut')}
                                title={t('chat.leaveOut')}
                                onClick={() => excludeJob(job.id)}
                            >
                                <X className="h-3 w-3" />
                            </button>
                        </span>
                    </p>
                )}
                <div className="flex items-end gap-2">
                    <textarea
                        ref={box}
                        autoFocus
                        rows={1}
                        value={draft}
                        maxLength={20_000}
                        onChange={e => setDraft(e.target.value)}
                        onKeyDown={sendOnEnter}
                        placeholder={t('chat.placeholder')}
                        aria-label={t('chat.placeholder')}
                        className="field-sizing-content max-h-48 min-h-9 min-w-0 flex-1 resize-none rounded-md border bg-background px-3 py-2 placeholder:text-muted-foreground"
                    />
                    {working ? (
                        <Button type="button" size="sm" variant="outline" onClick={stop}>
                            <Square />
                            {t('hunt.stop')}
                        </Button>
                    ) : (
                        <Button
                            type="submit"
                            size="icon"
                            className="shrink-0"
                            disabled={!text}
                            aria-label={t('chat.send')}
                        >
                            <ArrowUp />
                        </Button>
                    )}
                </div>
                {settings && (
                    <p className="text-xs text-muted-foreground">
                        {t('chat.by', {
                            ai: [
                                settings.provider === 'custom'
                                    ? settings.custom_url
                                    : t(`providers.${settings.provider}`),
                                settings.model
                            ].filter(Boolean).join(', ')
                        })}
                    </p>
                )}
            </div>
        </form>
    );
}
