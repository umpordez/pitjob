import {
    Archive,
    Bookmark,
    Columns3,
    FileText,
    Footprints,
    History,
    Inbox,
    MessageSquareText,
    Radar,
    Settings,
    Sparkles,
    User,
    type LucideIcon
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
    BrowserRouter,
    Link,
    Navigate,
    NavLink,
    Route,
    Routes,
    useLocation,
    useSearchParams
} from 'react-router-dom';
import { ChatPanel } from '@/components/chat-panel';
import { ErrorBoundary } from '@/components/error-boundary';
import { LanguageMenu } from '@/components/language-menu';
import { ThemeProvider } from '@/components/theme-provider';
import { ThemeToggle } from '@/components/theme-toggle';
import { Toaster } from '@/components/ui/sonner';
import { AssistantProvider, useAssistant } from '@/hooks/use-assistant';
import { useHunts } from '@/hooks/use-hunts';
import { useNow } from '@/hooks/use-now';
import { useSyncLocale } from '@/hooks/use-settings';
import { useSetup } from '@/hooks/use-setup';
import { useStats } from '@/hooks/use-stats';
import { cn, formatAge, formatAgo } from '@/lib/utils';
import AnswersPage from '@/pages/answers';
import ChatPage from '@/pages/chat';
import HistoryPage from '@/pages/history';
import HuntPage from '@/pages/hunt';
import JobsPage from '@/pages/jobs';
import PipelinePage from '@/pages/pipeline';
import ProfilePage from '@/pages/profile';
import ResumePage from '@/pages/resume';
import SettingsPage from '@/pages/settings';
import WelcomePage, { hasSkippedWelcome } from '@/pages/welcome';
import { lastUpdate } from '@shared/hunts';
import { APPLIED, type Status } from '@shared/jobs';

// The first run is read from top to bottom: a column in the middle.
const PAGES = [
    { path: '/pipeline', Page: PipelinePage },
    { path: '/hunt', Page: HuntPage },
    { path: '/history', Page: HistoryPage },
    { path: '/profile', Page: ProfilePage },
    { path: '/resume', Page: ResumePage },
    { path: '/answers', Page: AnswersPage },
    { path: '/settings', Page: SettingsPage },
    { path: '/welcome', Page: WelcomePage, narrow: true }
];

/** The page of the address, or what went wrong drawing it. */
function Pages() {
    const { pathname } = useLocation();
    return (
        // The key gives the next page a clean start.
        <ErrorBoundary key={pathname}>
            <Routes>
                <Route path="/jobs" element={<JobsPage />} />
                <Route path="/chat" element={<ChatPage />} />
                {PAGES.map(({ path, Page, narrow }) => (
                    <Route
                        key={path}
                        path={path}
                        element={(
                            <Column narrow={narrow}>
                                <Page />
                            </Column>
                        )}
                    />
                ))}
                <Route path="*" element={<Navigate to="/jobs" replace />} />
            </Routes>
        </ErrorBoundary>
    );
}

export default function App() {
    useSyncLocale();
    return (
        <ThemeProvider>
            <BrowserRouter>
                <AssistantProvider>
                    <FirstRun />
                    <div className="flex h-dvh flex-col overflow-hidden md:flex-row">
                        <Sidebar />
                        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto">
                            <Pages />
                        </main>
                    </div>
                    <ChatPanel />
                </AssistantProvider>
            </BrowserRouter>
            <Toaster />
        </ThemeProvider>
    );
}

function Column({ narrow, children }: { narrow?: boolean; children: ReactNode }) {
    return (
        <div className={cn('mx-auto px-5 py-8 md:px-10', narrow ? 'max-w-3xl' : 'max-w-[100rem]')}>
            {children}
        </div>
    );
}

/** Until there is an AI and a profile, every page leads to the wizard. */
function FirstRun() {
    const { pathname } = useLocation();
    const { data: setup } = useSetup();
    const ready = !setup || (setup.has_ai && setup.has_profile);
    if (ready || pathname === '/welcome' || hasSkippedWelcome()) {
        return null;
    }
    return <Navigate to="/welcome" replace />;
}

const ITEM = 'flex shrink-0 items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm '
    + 'text-muted-foreground hover:bg-accent hover:text-foreground';
const CURRENT = 'bg-primary/10 text-primary font-semibold hover:bg-primary/10 hover:text-primary';

const FOLDERS: { status: Status; icon: LucideIcon }[] = [
    { status: 'new', icon: Inbox },
    { status: 'saved', icon: Bookmark }
];
const IN_PIPELINE: string[] = ['applied', 'interview', 'offer', 'rejected'];

/**
 * In the order of a job search: find, choose, follow what was sent.
 * Then what is about the person.
 */
function Sidebar() {
    const { t } = useTranslation();
    const { pathname } = useLocation();
    const [params] = useSearchParams();
    const { data: stats } = useStats();
    const { data: hunts } = useHunts();
    const now = useNow();
    const updated = lastUpdate(hunts?.rows ?? [])?.utc_finished_on;
    const onJobs = pathname === '/jobs';
    const folder = params.get('status') ?? 'new';
    const due = stats?.follow_ups.length ?? 0;

    return (
        <nav
            aria-label={t('nav.label')}
            className={cn(
                'flex shrink-0 gap-0.5 overflow-x-auto border-b bg-card p-2',
                'md:w-56 md:flex-col md:overflow-y-auto md:border-b-0 md:border-r md:p-3'
            )}
        >
            <Link
                to="/jobs"
                className="hidden items-center gap-2 px-2.5 pb-3 pt-1 text-lg font-semibold md:flex"
            >
                <img src="/favicon.svg" alt="" className="h-6 w-6" />
                {'pitjob'}
            </Link>

            <Ask />
            <Item to="/chat" icon={History} label={t('nav.chats')} />
            <Rule />
            <Item to="/hunt" icon={Radar} label={t('nav.hunt')}>
                {hunts?.running
                    ? (
                        <span
                            title={t('hunt.running')}
                            className="h-2 w-2 animate-pulse rounded-full bg-primary"
                        />
                    )
                    : updated && (
                        <span
                            title={t('hunt.updated', { when: formatAgo(updated, now) })}
                            className="hidden text-xs font-normal text-muted-foreground md:inline"
                        >
                            {formatAge(updated, now)}
                        </span>
                    )}
            </Item>
            {FOLDERS.map(({ status, icon }) => (
                <Folder
                    key={status}
                    status={status}
                    icon={icon}
                    current={onJobs && folder === status}
                    count={stats?.counts[status]}
                />
            ))}

            <Rule />
            <Item
                to="/pipeline"
                icon={Columns3}
                label={t('nav.pipeline')}
                // The lists its columns open are part of it.
                current={onJobs && IN_PIPELINE.includes(folder)}
            >
                {due > 0 && (
                    <span
                        title={t('nav.followUps', { count: due })}
                        className="rounded-sm bg-maybe/20 px-1.5 text-xs tabular-nums text-maybe"
                    >
                        {due}
                    </span>
                )}
                <span className="text-xs tabular-nums text-muted-foreground">
                    {stats && (APPLIED.reduce((sum, one) => sum + stats.counts[one], 0) || '')}
                </span>
            </Item>
            <Folder
                status="archived"
                icon={Archive}
                current={onJobs && folder === 'archived'}
                count={undefined}
            />
            <Item to="/history" icon={Footprints} label={t('nav.history')} />

            <Rule />
            <Item to="/profile" icon={User} label={t('nav.profile')} />
            <Item to="/resume" icon={FileText} label={t('nav.resume')} />
            <Item to="/answers" icon={MessageSquareText} label={t('nav.answers')} />
            <Item to="/settings" icon={Settings} label={t('nav.settings')} />

            <div className="flex shrink-0 gap-1 md:mt-auto md:pt-3">
                <ThemeToggle />
                <LanguageMenu />
            </div>
        </nav>
    );
}

/** Opens the assistant beside the page. */
function Ask() {
    const { t } = useTranslation();
    const { pathname } = useLocation();
    const { open, setOpen, run, show } = useAssistant();
    // There it is the page itself, so it asks something new.
    const onChat = pathname === '/chat';
    return (
        <button
            type="button"
            aria-expanded={!onChat && open}
            onClick={() => onChat ? show(null) : setOpen(!open)}
            className={cn(ITEM, 'text-left', !onChat && open && CURRENT)}
        >
            <Sparkles className="h-4 w-4" />
            <span className="flex-1">{t('nav.ask')}</span>
            {run?.state === 'working'
                ? (
                    <span
                        title={t('chat.working')}
                        className="h-2 w-2 animate-pulse rounded-full bg-primary"
                    />
                )
                : (
                    <kbd className="hidden font-sans text-xs text-muted-foreground md:inline">
                        {/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K'}
                    </kbd>
                )}
        </button>
    );
}

function Rule() {
    return <div className="mx-1 w-px shrink-0 bg-border md:mx-2.5 md:my-2 md:h-px md:w-auto" />;
}

function Folder({ status, icon: Icon, current, count }: {
    status: Status;
    icon: LucideIcon;
    current: boolean;
    count: number | undefined;
}) {
    const { t } = useTranslation();
    return (
        <Link
            to={status === 'new' ? '/jobs' : `/jobs?status=${status}`}
            aria-current={current ? 'page' : undefined}
            className={cn(ITEM, current && CURRENT)}
        >
            <Icon className="h-4 w-4" />
            <span className="flex-1 whitespace-nowrap">{t(`folders.${status}`)}</span>
            <span className="text-xs tabular-nums text-muted-foreground">{count || ''}</span>
        </Link>
    );
}

function Item({ to, icon: Icon, label, current = false, children }: {
    to: string;
    icon: LucideIcon;
    label: string;
    current?: boolean;
    children?: ReactNode;
}) {
    return (
        <NavLink to={to} className={({ isActive }) => cn(ITEM, (isActive || current) && CURRENT)}>
            <Icon className="h-4 w-4" />
            <span className="flex-1 whitespace-nowrap">{label}</span>
            {children}
        </NavLink>
    );
}
