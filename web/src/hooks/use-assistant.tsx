import {
    createContext, useContext, useRef, useState, type ReactNode
} from 'react';
import { CHATS_KEY } from '@/hooks/use-chats';
import { ask } from '@/lib/ask';
import fetchApi from '@/lib/fetch-api';
import { invalidate, queryClient, showError } from '@/lib/query-client';
import type { Chat, ChatStep } from '@shared/chat';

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
    const [chatId, setChatId] = useState<string | null>(null);
    const [run, setRun] = useState<Run | null>(null);
    const [draft, setDraft] = useState('');
    const [leftOut, leaveOut] = useState<string | null>(null);
    const abort = useRef<AbortController | null>(null);

    const change = (changes: (current: Run) => Partial<Run>) =>
        setRun(current => current && { ...current, ...changes(current) });

    async function send(text: string, jobId?: string) {
        if (abort.current) {
            return;
        }
        const controller = new AbortController();
        abort.current = controller;
        setDraft('');
        let id = chatId;
        let taken = false;
        let answered = false;
        try {
            if (!id) {
                id = (await fetchApi<{ chat: Chat }>('chats', {}, 'POST')).chat.id;
                setChatId(id);
            }
            setRun({
                chatId: id, question: text, state: 'working',
                doing: null, steps: [], error: null
            });
            taken = await ask(id, { text, job_id: jobId }, controller.signal, event => {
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
                } else {
                    answered = true;
                }
            });
        } catch (err) {
            if (controller.signal.aborted) {
                // A tool may have been at work when it stopped.
                invalidate(...CHANGES);
                taken = true;
                change(() => ({ state: 'stopped' }));
            } else if (id) {
                console.error('[assistant] failed', err);
                change(() => ({
                    state: 'failed', error: { code: 'network', detail: '' }
                }));
            } else {
                showError(err);
            }
        }

        if (!taken) {
            // Back to the box, unless something else was typed there.
            setDraft(current => current || text);
        }
        // The saved messages replace what was shown while it ran.
        await queryClient.invalidateQueries({
            queryKey: CHATS_KEY, refetchType: 'all'
        });
        if (answered) {
            setRun(null);
        } else {
            change(() => ({ question: null }));
        }
        abort.current = null;
    }

    return (
        <AssistantContext.Provider
            value={{
                open, setOpen, chatId, show: setChatId, run, draft, setDraft,
                leftOut, leaveOut, send, stop: () => abort.current?.abort()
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
