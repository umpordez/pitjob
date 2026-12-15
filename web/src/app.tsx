import { ListTodo } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BrowserRouter, Navigate, NavLink, Route, Routes } from 'react-router-dom';
import { LanguageMenu } from '@/components/language-menu';
import { ThemeProvider } from '@/components/theme-provider';
import { ThemeToggle } from '@/components/theme-toggle';
import { Toaster } from '@/components/ui/sonner';
import { cn } from '@/lib/utils';
import ItemsPage from '@/pages/items';

// A new page is one line here and its name under `nav` in i18n.
const PAGES = [
    { path: '/items', label: 'nav.items', icon: ListTodo, Page: ItemsPage }
] as const;

export default function App() {
    return (
        <ThemeProvider defaultTheme="light">
            <BrowserRouter>
                <Header />
                <main className="mx-auto max-w-6xl p-6">
                    <Routes>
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

function Header() {
    const { t } = useTranslation();
    return (
        <header className="border-b">
            <div className="mx-auto max-w-6xl px-6 h-14 flex items-center gap-6">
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
