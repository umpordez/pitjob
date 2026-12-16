import { SquarePen, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { useAssistant } from '@/hooks/use-assistant';
import { useChats, useDeleteChat } from '@/hooks/use-chats';
import { useConfirm } from '@/hooks/use-confirm';
import { useNow } from '@/hooks/use-now';
import { cn, formatAgo, formatDateTime } from '@/lib/utils';
import type { Chat } from '@shared/chat';

/** Every past conversation, the last one used first, and a new one. */
export function ChatList({ onPick }: { onPick: () => void }) {
    const { t } = useTranslation();
    const confirm = useConfirm();
    const now = useNow();
    const { chatId, show } = useAssistant();
    const { data: chats } = useChats();
    const remove = useDeleteChat();

    function pick(id: string | null) {
        show(id);
        onPick();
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
        <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto p-2">
            <Button
                variant="outline"
                className="mb-2 w-full justify-start"
                onClick={() => pick(null)}
            >
                <SquarePen />
                {t('chat.new')}
            </Button>
            {chats?.length === 0 && (
                <p className="px-3 py-2 text-sm text-muted-foreground">{t('chat.none')}</p>
            )}
            {chats?.map(chat => (
                <div
                    key={chat.id}
                    className={cn(
                        'group flex items-center rounded-md pr-1',
                        chat.id === chatId ? 'bg-accent font-semibold' : 'hover:bg-accent/50'
                    )}
                >
                    <button
                        type="button"
                        aria-current={chat.id === chatId}
                        title={chat.title}
                        onClick={() => pick(chat.id)}
                        className="min-w-0 flex-1 px-3 py-2 text-left"
                    >
                        <span className="block truncate">{chat.title}</span>
                        <span
                            title={formatDateTime(chat.utc_updated_on)}
                            className={cn(
                                'text-xs font-normal',
                                chat.working ? 'text-primary' : 'text-muted-foreground'
                            )}
                        >
                            {chat.working
                                ? t('chat.working')
                                : formatAgo(chat.utc_updated_on, now)}
                        </span>
                    </button>
                    {!chat.working && (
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
            ))}
        </div>
    );
}
