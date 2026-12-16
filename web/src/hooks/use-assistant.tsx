import {
    createContext, useContext, useEffect, useRef, useState, type ReactNode
} from 'react';
import { CHATS_KEY, useChats } from '@/hooks/use-chats';
import { ask } from '@/lib/ask';
import fetchApi from '@/lib/fetch-api';
import { invalidate, queryClient, showError } from '@/lib/query-client';
import type { Chat, ChatInput, ChatStep } from '@shared/chat';

// The conversation on screen, for when this tab reloads.
const ON_SCREEN = 'pitjob-chat';
// What a tool of the assistant can change. The stats are under jobs.
const CHANGES = [['jobs'], ['profile'], ['answers'], ['hunts']];

/** What it is at now: a tool, or "thinking" and "reading". */
export interface Doing {
    tool: string;
    detail: string;
}

/** The message being answered, or the last one when it did not end well. */
export interface Run {
    chatId: string;
    /** null once it is among the saved messages. */
    question: string | null;
    state: 'working' | 'stopped' | 'failed';
    doing: Doing | null;
    steps: ChatStep[];
    error: { code: string; detail: string } | null;
}

interface Assistant {
    /** The side panel. */
    open: boolean;
    setOpen: (open: boolean) => void;
    /** The conversation on screen; null is a new one. */
    chatId: string | null;
    show: (chatId: string | null) => void;
    /** One at a time, whatever conversation is on screen. */
    run: Run | null;
    /** Being typed. Kept here so closing the panel does not lose it. */
    draft: string;
    setDraft: (draft: string) => void;
    /** The job taken off the conversation by hand. */
    leftOut: string | null;
    leaveOut: (jobId: string | null) => void;
    send: (text: string, jobId?: string) => Promise<void>;
    stop: () => void;
}

const AssistantContext = createContext<Assistant | null>(null);

/**
 * Holds the conversation above the pages, so an answer goes on while
 * the person moves around the app.
 */
export function AssistantProvider({ children }: { children: ReactNode }) {
    const [open, setOpen] = useState(false);
    const [chatId, setChatId] = useState(() => sessionStorage.getItem(ON_SCREEN));
    const [run, setRun] = useState<Run | null>(null);
    const [draft, setDraft] = useState('');
    const [leftOut, leaveOut] = useState<string | null>(null);
    const busy = useRef(false);
    const { data: chats } = useChats();
    const waiting = chats?.find(({ working }) => working)?.id;

    const change = (changes: (current: Run) => Partial<Run>) =>
        setRun(current => current && { ...current, ...changes(current) });

    function show(id: string | null) {
        setChatId(id);
        if (id) {
            sessionStorage.setItem(ON_SCREEN, id);
        } else {
            sessionStorage.removeItem(ON_SCREEN);
        }
    }

    /** Without an `input`, the answer is already on its way. */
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
                    // A tool may have been at work when it stopped.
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
        // The saved messages replace what was shown while it ran.
        await queryClient.invalidateQueries({
            queryKey: CHATS_KEY, refetchType: 'all'
        });
        // One that ended before this page came has nothing to say.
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
        // One asked again did not come from the box.
        setDraft(current => current.trim() === text ? '' : current);
        let taken = false;
        try {
            let id = chatId;
            if (!id) {
                id = (await fetchApi<{ chat: Chat }>('chats', {}, 'POST')).chat.id;
                show(id);
            }
            taken = await follow(id, { text, job_id: jobId });
        } catch (err) {
            showError(err);
        }
        if (!taken) {
            // Back to the box, unless something else was typed there.
            setDraft(current => current || text);
        }
        busy.current = false;
    }

    async function stop() {
        if (run) {
            await fetchApi(`chats/${run.chatId}/stop`, {}, 'POST').catch(showError);
        }
    }

    // The page was reloaded, or another tab asked.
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
                leftOut, leaveOut, send, stop: () => void stop()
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
