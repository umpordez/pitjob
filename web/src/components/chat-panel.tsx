import { useEffect, useRef, useState } from 'react';
import { History, SquarePen, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { ChatList } from '@/components/chat-list';
import { ChatThread } from '@/components/chat-thread';
import { Button } from '@/components/ui/button';
import { useAssistant } from '@/hooks/use-assistant';

// Escape closes these first.
const OVER = '[role="dialog"]:not([data-chat]), [role="menu"]';

const isNarrow = () => window.matchMedia('(max-width: 639px)').matches;

/**
 * The assistant beside any page: over the content, which stays in use.
 * On /chat it is the page itself, so there is no panel there.
 */
export function ChatPanel() {
    const { t } = useTranslation();
    const { pathname } = useLocation();
    const { open, setOpen, chatId, show } = useAssistant();
    const panel = useRef<HTMLElement>(null);
    const before = useRef<HTMLElement | null>(null);
    // The past conversations take the place of the one on screen.
    const [listing, setListing] = useState(false);
    const visible = open && pathname !== '/chat';

    useEffect(() => {
        function handleKey(e: KeyboardEvent) {
            if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey
                && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                if (pathname !== '/chat') {
                    before.current = document.activeElement as HTMLElement | null;
                    setOpen(!open);
                }
                return;
            }
            if (e.key !== 'Escape' || !visible || document.querySelector(OVER)) {
                return;
            }
            const target = e.target as HTMLElement;
            // In a field of the page, Escape is about that field.
            if (panel.current?.contains(target) || !target.closest('input, textarea, select')) {
                setOpen(false);
                before.current?.focus();
            }
        }
        // Before the dialogs handle the key and are gone.
        window.addEventListener('keydown', handleKey, true);
        return () => window.removeEventListener('keydown', handleKey, true);
    });

    if (!visible) {
        return null;
    }
    return (
        <aside
            ref={panel}
            role="dialog"
            data-chat
            aria-label={t('nav.ask')}
            className="fixed inset-y-0 right-0 z-40 flex w-full flex-col border-l bg-card sm:w-[420px]"
        >
            <header className="flex items-center gap-1 border-b py-2 pl-4 pr-2">
                <h2 className="flex-1 font-semibold">
                    {t(listing ? 'chat.history' : 'nav.ask')}
                </h2>
                {chatId && !listing && (
                    <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        title={t('chat.new')}
                        aria-label={t('chat.new')}
                        onClick={() => show(null)}
                    >
                        <SquarePen />
                    </Button>
                )}
                <Button
                    aria-pressed={listing}
                    onClick={() => setListing(!listing)}
                    variant={listing ? 'secondary' : 'ghost'}
                    size="icon"
                    className="h-8 w-8"
                    title={t('chat.history')}
                    aria-label={t('chat.history')}
                >
                    <History />
                </Button>
                <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    title={t('chat.close')}
                    aria-label={t('chat.close')}
                    onClick={() => setOpen(false)}
                >
                    <X />
                </Button>
            </header>
            {listing
                ? <ChatList onPick={() => setListing(false)} />
                // Covering the page it leads to would hide it.
                : <ChatThread onFollow={() => isNarrow() && setOpen(false)} />}
        </aside>
    );
}
