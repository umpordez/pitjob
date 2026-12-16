import { useState } from 'react';
import { History, SquarePen, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ChatThread } from '@/components/chat-thread';
import { Button } from '@/components/ui/button';
import { useAssistant } from '@/hooks/use-assistant';
import { useChats, useDeleteChat } from '@/hooks/use-chats';
import { useConfirm } from '@/hooks/use-confirm';
import { cn, formatDateTime } from '@/lib/utils';
import type { Chat } from '@shared/chat';

/** Every past conversation, and the one being read. */
export default function ChatPage() {
    const { t } = useTranslation();
    const confirm = useConfirm();
    const { chatId, show, run, setOpen } = useAssistant();
    const { data: chats } = useChats();
    const remove = useDeleteChat();
    // On a narrow screen the list and the conversation take turns.
    const [listing, setListing] = useState(false);

    function pick(id: string | null) {
        show(id);
        setListing(false);
    }

    async function handleDelete(chat: Chat) {
        const ok = await confirm({
            title: t('chat.deleteTitle'),
            description: t('chat.deleteBody', { title: chat.title }),
            confirmLabel: t('common.delete'),
            variant: 'destructive'
        });
        if (ok) {
            remove.mutate(chat.id, {
                onSuccess: () => chat.id === chatId && show(null)
            });
        }
    }

    return (
        <div className="flex h-full">
            <section
                aria-label={t('chat.history')}
                className={cn(
                    'h-full w-full shrink-0 flex-col border-r lg:flex lg:w-72',
                    listing ? 'flex' : 'hidden'
                )}
            >
                <header className="flex items-center gap-2 p-3 pl-5">
                    <h1 className="flex-1 text-xl font-semibold">{t('nav.ask')}</h1>
                    <Button size="sm" variant="outline" onClick={() => pick(null)}>
                        <SquarePen />
                        {t('chat.newShort')}
                    </Button>
                </header>
                <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 pb-2">
                    {chats?.length === 0 && (
                        <p className="px-3 py-2 text-sm text-muted-foreground">{t('chat.none')}</p>
                    )}
                    {chats?.map(chat => {
                        const working = run?.state === 'working' && run.chatId === chat.id;
                        return (
                            <div
                                key={chat.id}
                                className={cn(
                                    'group flex items-center rounded-md pr-1',
                                    chat.id === chatId
                                        ? 'bg-accent font-semibold'
                                        : 'hover:bg-accent/50'
                                )}
                            >
                                <button
                                    type="button"
                                    aria-current={chat.id === chatId}
                                    onClick={() => pick(chat.id)}
                                    className="min-w-0 flex-1 px-3 py-2 text-left"
                                >
                                    <span className="block truncate">{chat.title}</span>
                                    <span className="text-xs font-normal text-muted-foreground">
                                        {working
                                            ? t('chat.working')
                                            : formatDateTime(chat.utc_updated_on)}
                                    </span>
                                </button>
                                {!working && (
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-8 w-8 text-muted-foreground lg:opacity-0 lg:focus-visible:opacity-100 lg:group-hover:opacity-100"
                                        aria-label={t('chat.deleteTitle')}
                                        title={t('chat.deleteTitle')}
                                        onClick={() => void handleDelete(chat)}
                                    >
                                        <Trash2 />
                                    </Button>
                                )}
                            </div>
                        );
                    })}
                </div>
            </section>
            <section className={cn('min-w-0 flex-1 flex-col lg:flex', listing ? 'hidden' : 'flex')}>
                <div className="border-b p-2 lg:hidden">
                    <Button size="sm" variant="ghost" onClick={() => setListing(true)}>
                        <History />
                        {t('chat.history')}
                    </Button>
                </div>
                {/* The conversation goes along, in the panel. */}
                <ChatThread
                    onFollow={() => setOpen(window.matchMedia('(min-width: 640px)').matches)}
                />
            </section>
        </div>
    );
}
