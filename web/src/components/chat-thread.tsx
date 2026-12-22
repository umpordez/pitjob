import { useEffect, useRef, type FormEvent, type KeyboardEvent } from 'react';
import {
    ArrowUp, Check, ChevronRight, Copy, PencilLine, RotateCcw, Sparkles, Square, TriangleAlert, X
} from 'lucide-react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { Markdown } from '@/components/markdown';
import { Tag } from '@/components/page';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAssistant, type Doing, type Run } from '@/hooks/use-assistant';
import { useChats, useMessages } from '@/hooks/use-chats';
import { useCopy } from '@/hooks/use-copy';
import { useJob } from '@/hooks/use-jobs';
import { useSeconds } from '@/hooks/use-seconds';
import { useSettings } from '@/hooks/use-settings';
import type { Messages } from '@/i18n';
import { plainText } from '@/lib/markdown';
import { cn } from '@/lib/utils';
import type { ChatMessage, ChatStep } from '@shared/chat';
import type { ErrorCode } from '@shared/errors';
import type { Job } from '@shared/jobs';
import type { Settings } from '@shared/settings';

const STARTERS = ['today', 'compare', 'pay', 'profile'] as const;
const JOB_STARTERS = ['worth', 'write', 'interview', 'company'] as const;

// Within this of the end, what comes next is followed.
const NEAR_END = 120;

/** The job open on /jobs, unless it was taken off the conversation. */
function useJobOnScreen(): Job | undefined {
    const { pathname } = useLocation();
    const [params] = useSearchParams();
    const { leftOut } = useAssistant();
    const id = pathname === '/jobs' ? params.get('job') : null;
    const { data } = useJob(id);
    return id && id !== leftOut ? data?.job : undefined;
}

/**
 * The conversation and the box to write in. The side panel and /chat
 * show the same one.
 */
export function ChatThread({ onFollow }: {
    /** A link of an answer led to another page of the app. */
    onFollow: () => void;
}) {
    const { t } = useTranslation();
    const { chatId, run, send } = useAssistant();
    const { data: settings } = useSettings();
    const { data: messages, isError } = useMessages(chatId);
    const { data: chats } = useChats();
    const job = useJobOnScreen();
    const noAi = settings?.provider === 'none';
    const scroller = useRef<HTMLDivElement>(null);
    const lastQuestion = useRef<HTMLDivElement>(null);
    const here = run && run.chatId === chatId ? run : null;
    const last = messages?.at(-1);
    // The server saves it at once, so it may be among the messages already.
    const isSaved = last?.role === 'user' && last.text === here?.question?.trim();
    const question = isSaved ? null : here?.question ?? null;
    // Stopped, failed, or the server closed in the middle of it.
    const isUnanswered = !noAi && last?.role === 'user'
        && run?.state !== 'working'
        && !chats?.some(({ id, working }) => id === chatId && working);
    const asked = messages?.filter(({ role }) => role === 'user').at(-1)?.id;

    // A new question, an answer or another conversation: the question
    // goes to the top, so the answer is read from its start.
    useEffect(() => {
        const box = scroller.current;
        const target = lastQuestion.current;
        if (box && target) {
            box.scrollTop += target.getBoundingClientRect().top
                - box.getBoundingClientRect().top - 16;
        }
    }, [chatId, question, messages?.length]);

    useEffect(() => {
        const box = scroller.current;
        if (box && box.scrollHeight - box.scrollTop - box.clientHeight < NEAR_END) {
            box.scrollTop = box.scrollHeight;
        }
    }, [here?.steps.length, here?.state]);

    return (
        <div className="flex min-h-0 flex-1 flex-col">
            <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
                <div className="mx-auto max-w-2xl space-y-6">
                    {!chatId && !here && !noAi && (
                        <Starters job={job} onPick={text => void send(text, job?.id)} />
                    )}
                    {chatId && !messages && !here && (
                        isError
                            ? <p className="text-muted-foreground">{t('errors.notFound')}</p>
                            : <Skeleton className="h-24" />
                    )}
                    {messages?.map(message => message.role === 'user'
                        ? (
                            <Question
                                key={message.id}
                                ref={message.id === asked && !question ? lastQuestion : undefined}
                                text={message.text}
                            />
                        )
                        : <Answer key={message.id} message={message} onFollow={onFollow} />)}
                    {question && <Question ref={lastQuestion} text={question} />}
                    {here && <Progress run={here} />}
                    {isUnanswered && (
                        <div className="space-y-2">
                            {!here && (
                                <p className="text-sm text-muted-foreground">
                                    {t('chat.unanswered')}
                                </p>
                            )}
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={() => void send(last.text, job?.id)}
                            >
                                <RotateCcw />
                                {t('chat.again')}
                            </Button>
                        </div>
                    )}
                    {/* Past conversations can still be read. */}
                    {noAi && <NoAi />}
                </div>
            </div>
            {!noAi && <Composer job={job} settings={settings} />}
        </div>
    );
}

function Question({ text, ref }: {
    text: string;
    ref?: React.Ref<HTMLDivElement>;
}) {
    const { t } = useTranslation();
    return (
        <div ref={ref} className="flex justify-end">
            <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-lg bg-primary/10 px-3 py-2">
                <span className="sr-only">{`${t('chat.you')}: `}</span>
                {text}
            </p>
        </div>
    );
}

function Answer({ message, onFollow }: { message: ChatMessage; onFollow: () => void }) {
    const { t } = useTranslation();
    const copy = useCopy();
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
            <Button
                size="sm"
                variant="ghost"
                className="-ml-2 h-7 px-2 text-muted-foreground"
                onClick={() => void copy(plainText(message.text))}
            >
                <Copy />
                {t('jobs.copy')}
            </Button>
        </div>
    );
}

/** Whose words come next. */
function By() {
    const { t } = useTranslation();
    return (
        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
            <Sparkles className="h-4 w-4" />
            {t('chat.assistant')}
        </span>
    );
}

/** The name of a tool the AI made up has no text: it shows as it came. */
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

/** What the assistant did: a pencil is something it changed. */
function Steps({ steps }: { steps: ChatStep[] }) {
    const { t } = useTranslation();
    return (
        <ul className="space-y-1 text-sm text-muted-foreground">
            {steps.map((step, at) => {
                const [Icon, color, hint] = !step.ok
                    ? [TriangleAlert, 'text-maybe', t('chat.stepFailed')] as const
                    : step.changed
                        ? [PencilLine, 'text-primary', t('chat.stepChanged')] as const
                        : [Check, 'text-muted-foreground', undefined] as const;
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

/** The answer on its way, or why there is none. */
function Progress({ run }: { run: Run }) {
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
                    {/* Not read aloud every second. */}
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
                    {run.error.code === 'noAi'
                        ? <ToSettings />
                        : run.error.detail && (
                            <p className="break-words text-sm text-muted-foreground">
                                {run.error.detail}
                            </p>
                        )}
                </div>
            )}
        </div>
    );
}

function Starters({ job, onPick }: { job?: Job; onPick: (text: string) => void }) {
    const { t } = useTranslation();
    const texts = job
        ? JOB_STARTERS.map(key => t(`chat.jobStarters.${key}`))
        : STARTERS.map(key => t(`chat.starters.${key}`));
    return (
        <div className="space-y-4 pt-2">
            <p className="text-muted-foreground">{t('chat.intro')}</p>
            <ul className="space-y-1.5">
                {texts.map(text => (
                    <li key={text}>
                        <button
                            type="button"
                            onClick={() => onPick(text)}
                            className="w-full rounded-md border bg-background px-3 py-2 text-left hover:border-primary hover:bg-accent"
                        >
                            {text}
                        </button>
                    </li>
                ))}
            </ul>
        </div>
    );
}

function ToSettings() {
    const { t } = useTranslation();
    const { setOpen } = useAssistant();
    return (
        <Button asChild size="sm" variant="outline">
            <Link to="/settings" onClick={() => setOpen(false)}>{t('chat.toSettings')}</Link>
        </Button>
    );
}

function NoAi() {
    const { t } = useTranslation();
    return (
        <div className="space-y-3 pt-2">
            <p className="font-semibold">{t('chat.noAi')}</p>
            <p className="text-muted-foreground">{t('chat.noAiBody')}</p>
            <ToSettings />
        </div>
    );
}

function Composer({ job, settings }: { job?: Job; settings?: Settings }) {
    const { t } = useTranslation();
    const { run, draft, setDraft, leaveOut, send, stop } = useAssistant();
    const working = run?.state === 'working';
    const text = draft.trim();
    const box = useRef<HTMLTextAreaElement>(null);

    // A suggestion that was clicked is gone with the focus: without
    // this, what is typed next would be shortcuts of the page behind.
    useEffect(() => {
        if (working) {
            box.current?.focus();
        }
    }, [working]);

    function submit(e?: FormEvent) {
        e?.preventDefault();
        if (text && !working) {
            void send(text, job?.id);
        }
    }

    function handleKey(e: KeyboardEvent) {
        // Enter while composing an accent or a character is not "send".
        if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            submit();
        }
    }

    return (
        <form onSubmit={submit} className="border-t px-4 py-3">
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
                                onClick={() => leaveOut(job.id)}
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
                        onKeyDown={handleKey}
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
                            size="sm"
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
