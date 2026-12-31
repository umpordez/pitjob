import {
    createContext, useContext, useEffect, useRef, useState, type ReactNode
} from 'react';
import { CHATS_KEY, useChats } from '@/hooks/use-chats';
import { ask } from '@/lib/ask';
import fetchApi from '@/lib/fetch-api';
import { invalidate, queryClient, showError } from '@/lib/query-client';
import type { Chat, ChatInput, ChatStep } from '@shared/chat';

const ON_SCREEN = 'pitjob-chat';
const CHANGES = [['jobs'], ['profile'], ['answers'], ['hunts']];

export interface Doing {
    tool: string;
    detail: string;
}

export interface Run {
    chatId: string;
    question: string | null;
    state: 'working' | 'stopped' | 'failed';
    doing: Doing | null;
    steps: ChatStep[];
    error: { code: string; detail: string } | null;
}

interface Assistant {
    open: boolean;
    setOpen: (open: boolean) => void;
    chatId: string | null;
    show: (chatId: string | null) => void;
    run: Run | null;
    draft: string;
    setDraft: (draft: string) => void;
    leftOut: string | null;
    leaveOut: (jobId: string | null) => void;
    askAbout: (jobId: string) => void;
    send: (text: string, jobId?: string) => Promise<void>;
    stop: () => void;
}

const AssistantContext = createContext<Assistant | null>(null);

export function AssistantProvider({ children }: { children: ReactNode }) {
    const [open, setOpen] = useState(false);
    const [chatId, setChatId] = useState(() => sessionStorage.getItem(ON_SCREEN));
    const [chatJobId, setChatJobId] = useState<string | null>(null);
    const [run, setRun] = useState<Run | null>(null);
    const [draft, setDraft] = useState('');
    const [leftOut, leaveOut] = useState<string | null>(null);
    const busy = useRef(false);
    const { data: chats } = useChats();
    const waiting = chats?.find(({ working }) => working)?.id;

    const change = (changes: (current: Run) => Partial<Run>) =>
        setRun(current => current && { ...current, ...changes(current) });

    function show(id: string | null, jobId: string | null = null) {
        setChatId(id);
        setChatJobId(jobId);
        if (id) {
            sessionStorage.setItem(ON_SCREEN, id);
        } else {
            sessionStorage.removeItem(ON_SCREEN);
        }
    }

    function askAbout(jobId: string) {
        if (jobId !== chatJobId) {
            show(null, jobId);
        }
        leaveOut(null);
        setOpen(true);
    }

    async function follow(id: string, input: ChatInput | null): Promise<boolean> {
        let taken = false;
        let answered = false;
        setRun({
            chatId: id, question: input?.text ?? null, state: 'working',
            doing: null, steps: [], error: null
        });
        try {
            taken = await ask(id, input, event => {
                if (event.type === 'doing') {
                    const { tool, detail } = event;
                    change(() => ({ doing: { tool, detail } }));
                } else if (event.type === 'step') {
                    change(({ steps }) => ({ steps: [...steps, event.step] }));
                    if (event.step.changed) {
                        invalidate(...CHANGES);
                    }
                } else if (event.type === 'error') {
                    const { code, detail } = event;
                    change(() => ({ state: 'failed', error: { code, detail } }));
                } else if (event.type === 'stopped') {
                    invalidate(...CHANGES);
                    change(() => ({ state: 'stopped' }));
                } else {
                    answered = true;
                }
            });
        } catch (err) {
            console.error('[assistant] failed', err);
            change(() => ({
                state: 'failed', error: { code: 'network', detail: '' }
            }));
        }
        await queryClient.invalidateQueries({
            queryKey: CHATS_KEY, refetchType: 'all'
        });
        if (answered || (!input && !taken)) {
            setRun(null);
        } else {
            change(() => ({ question: null }));
        }
        return taken;
    }

    async function send(text: string, jobId?: string) {
        if (busy.current) {
            return;
        }
        busy.current = true;
        setDraft(current => current.trim() === text ? '' : current);
        let taken = false;
        try {
            let id = chatId;
            if (!id) {
                id = (await fetchApi<{ chat: Chat }>('chats', {}, 'POST')).chat.id;
                show(id, jobId);
            }
            taken = await follow(id, { text, job_id: jobId });
        } catch (err) {
            showError(err);
        }
        if (!taken) {
            setDraft(current => current || text);
        }
        busy.current = false;
    }

    async function stop() {
        if (run) {
            await fetchApi(`chats/${run.chatId}/stop`, {}, 'POST').catch(showError);
        }
    }

    useEffect(() => {
        if (waiting && !busy.current) {
            busy.current = true;
            void follow(waiting, null).finally(() => {
                busy.current = false;
            });
        }
    }, [waiting]);

    return (
        <AssistantContext.Provider
            value={{
                open, setOpen, chatId, show, run, draft, setDraft,
                leftOut, leaveOut, askAbout, send, stop: () => void stop()
            }}
        >
            {children}
        </AssistantContext.Provider>
    );
}

export function useAssistant(): Assistant {
    const context = useContext(AssistantContext);
    if (!context) {
        throw new Error('useAssistant must be used within an AssistantProvider');
    }
    return context;
}
