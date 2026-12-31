import {
    createContext, useContext, useEffect, useRef, useState, type ReactNode
} from 'react';
import { CHATS_KEY, useChats } from '@/hooks/use-chats';
import { ask } from '@/lib/ask';
import fetchApi from '@/lib/fetch-api';
import { invalidate, queryClient, showError } from '@/lib/query-client';
import type { Chat, ChatEvent, ChatInput, ChatStep } from '@shared/chat';

const STORAGE_KEY = 'pitjob-chat';
const CHANGEABLE_KEYS = [['jobs'], ['profile'], ['answers'], ['hunts']];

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
    excludedJobId: string | null;
    excludeJob: (jobId: string | null) => void;
    askAbout: (jobId: string) => void;
    send: (text: string, jobId?: string) => Promise<void>;
    stop: () => void;
}

function changesAfter(event: ChatEvent, { steps }: Run): Partial<Run> {
    switch (event.type) {
        case 'doing':
            return { doing: { tool: event.tool, detail: event.detail } };
        case 'step':
            return { steps: [...steps, event.step] };
        case 'error':
            return {
                state: 'failed', error: { code: event.code, detail: event.detail }
            };
        case 'stopped':
            return { state: 'stopped' };
        case 'message':
            return {};
    }
}

const mayHaveChangedData = (event: ChatEvent): boolean =>
    event.type === 'stopped' || (event.type === 'step' && event.step.changed);

const AssistantContext = createContext<Assistant | null>(null);

export function AssistantProvider({ children }: { children: ReactNode }) {
    const [open, setOpen] = useState(false);
    const [chatId, setChatId] = useState(() => sessionStorage.getItem(STORAGE_KEY));
    const [chatJobId, setChatJobId] = useState<string | null>(null);
    const [run, setRun] = useState<Run | null>(null);
    const [draft, setDraft] = useState('');
    const [excludedJobId, excludeJob] = useState<string | null>(null);
    const busy = useRef(false);
    const { data: chats } = useChats();
    const waiting = chats?.find(({ working }) => working)?.id;

    const updateRun = (changes: (current: Run) => Partial<Run>) =>
        setRun(current => current && { ...current, ...changes(current) });

    function show(id: string | null, jobId: string | null = null) {
        setChatId(id);
        setChatJobId(jobId);
        if (id) {
            sessionStorage.setItem(STORAGE_KEY, id);
        } else {
            sessionStorage.removeItem(STORAGE_KEY);
        }
    }

    function askAbout(jobId: string) {
        if (jobId !== chatJobId) {
            show(null, jobId);
        }
        excludeJob(null);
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
                answered ||= event.type === 'message';
                updateRun(current => changesAfter(event, current));
                if (mayHaveChangedData(event)) {
                    invalidate(...CHANGEABLE_KEYS);
                }
            });
        } catch (err) {
            console.error('[assistant] failed', err);
            updateRun(() => ({
                state: 'failed', error: { code: 'network', detail: '' }
            }));
        }
        await queryClient.invalidateQueries({
            queryKey: CHATS_KEY, refetchType: 'all'
        });
        if (answered || (!input && !taken)) {
            setRun(null);
        } else {
            updateRun(() => ({ question: null }));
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
                excludedJobId, excludeJob, askAbout, send, stop: () => void stop()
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
