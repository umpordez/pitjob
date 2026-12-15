import {
    Briefcase,
    Columns3,
    FileText,
    MessageSquareText,
    Radar,
    Settings,
    User
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
    BrowserRouter,
    Navigate,
    NavLink,
    Route,
    Routes,
    useLocation
} from 'react-router-dom';
import { LanguageMenu } from '@/components/language-menu';
import { ThemeProvider } from '@/components/theme-provider';
import { ThemeToggle } from '@/components/theme-toggle';
import { Toaster } from '@/components/ui/sonner';
import { useSetup } from '@/hooks/use-setup';
import { cn } from '@/lib/utils';
import AnswersPage from '@/pages/answers';
import HuntPage from '@/pages/hunt';
import JobsPage from '@/pages/jobs';
import PipelinePage from '@/pages/pipeline';
import ProfilePage from '@/pages/profile';
import ResumePage from '@/pages/resume';
import SettingsPage from '@/pages/settings';
import WelcomePage, { hasSkippedWelcome } from '@/pages/welcome';

// A new page is one line here and its name under `nav` in i18n.
const PAGES = [
    { path: '/jobs', label: 'nav.jobs', icon: Briefcase, Page: JobsPage },
    { path: '/pipeline', label: 'nav.pipeline', icon: Columns3, Page: PipelinePage },
    { path: '/hunt', label: 'nav.hunt', icon: Radar, Page: HuntPage },
    { path: '/profile', label: 'nav.profile', icon: User, Page: ProfilePage },
    { path: '/resume', label: 'nav.resume', icon: FileText, Page: ResumePage },
    { path: '/answers', label: 'nav.answers', icon: MessageSquareText, Page: AnswersPage },
    { path: '/settings', label: 'nav.settings', icon: Settings, Page: SettingsPage }
] as const;

export default function App() {
    return (
        <ThemeProvider defaultTheme="dark">
            <BrowserRouter>
                <Header />
                <FirstRun />
                <main className="mx-auto max-w-[1600px] p-6">
                    <Routes>
                        <Route path="/welcome" element={<WelcomePage />} />
                        {PAGES.map(({ path, Page }) => (
                            <Route key={path} path={path} element={<Page />} />
                        ))}
                        <Route path="*" element={<Navigate to={PAGES[0].path} replace />} />
                    </Routes>
                </main>
            </BrowserRouter>
            <Toaster />
        </ThemeProvider>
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

function Header() {
    const { t } = useTranslation();
    return (
        <header className="border-b">
            <div className="mx-auto max-w-[1600px] px-6 h-14 flex items-center gap-6">
                <span className="font-bold">{'Jobpit'}</span>
                <nav className="flex flex-1 gap-1">
                    {PAGES.map(({ path, label, icon: Icon }) => (
                        <NavLink
                            key={path}
                            to={path}
                            className={({ isActive }) => cn(
                                'flex items-center gap-2 rounded-md px-3 py-1.5 text-sm',
                                isActive
                                    ? 'bg-muted font-medium'
                                    : 'text-muted-foreground hover:text-foreground'
                            )}
                        >
                            <Icon className="h-4 w-4" />
                            {t(label)}
                        </NavLink>
                    ))}
                </nav>
                <div className="flex gap-2">
                    <LanguageMenu />
                    <ThemeToggle />
                </div>
            </div>
        </header>
    );
}
