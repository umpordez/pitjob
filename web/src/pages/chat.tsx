import { useState } from 'react';
import { History } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ChatList } from '@/components/chat-list';
import { ChatThread } from '@/components/chat-thread';
import { Button } from '@/components/ui/button';
import { useAssistant } from '@/hooks/use-assistant';
import { cn } from '@/lib/utils';

/** Every past conversation, and the one being read. */
export default function ChatPage() {
    const { t } = useTranslation();
    const { chatId, setOpen } = useAssistant();
    // On a narrow screen the list and the conversation take turns.
    const [listing, setListing] = useState(!chatId);

    return (
        <div className="flex h-full">
            <section
                aria-label={t('chat.history')}
                className={cn(
                    'h-full w-full shrink-0 flex-col border-r lg:flex lg:w-80',
                    listing ? 'flex' : 'hidden'
                )}
            >
                <h1 className="px-5 pb-1 pt-3 text-xl font-semibold">{t('nav.chats')}</h1>
                <ChatList onPick={() => setListing(false)} />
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
