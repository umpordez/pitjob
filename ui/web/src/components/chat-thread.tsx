import { useEffect, useRef, type Ref } from 'react';
import { RotateCcw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Answer, Progress, ToSettings } from '@/components/chat-answer';
import { Composer } from '@/components/chat-composer';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAssistant } from '@/hooks/use-assistant';
import { useChats, useMessages } from '@/hooks/use-chats';
import { useJob } from '@/hooks/use-jobs';
import { useOpenJob } from '@/hooks/use-open-job';
import { useSettings } from '@/hooks/use-settings';
import type { Job } from '@shared/jobs';

const STARTERS = ['today', 'compare', 'pay', 'profile'] as const;
const JOB_STARTERS = ['worth', 'write', 'interview', 'company'] as const;

const NEAR_END = 120;

function useJobOnScreen(): Job | undefined {
    const { id } = useOpenJob();
    const { excludedJobId } = useAssistant();
    const { data } = useJob(id);
    return id && id !== excludedJobId ? data?.job : undefined;
}

export function ChatThread({ onFollow }: { onFollow: () => void }) {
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
    const isSaved = last?.role === 'user' && last.text === here?.question?.trim();
    const question = isSaved ? null : here?.question ?? null;
    const isUnanswered = !noAi && last?.role === 'user'
        && run?.state !== 'working'
        && !chats?.some(({ id, working }) => id === chatId && working);
    const asked = messages?.filter(({ role }) => role === 'user').at(-1)?.id;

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
                    {noAi && <NoAi />}
                </div>
            </div>
            {!noAi && <Composer job={job} settings={settings} />}
        </div>
    );
}

function Question({ text, ref }: {
    text: string;
    ref?: Ref<HTMLDivElement>;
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
