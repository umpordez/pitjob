import {
    createContext,
    useContext,
    useEffect,
    useState,
    type ReactNode
} from 'react';
import { MODES, PALETTES, type Mode, type Palette } from '@/lib/themes';

// index.html reads both before the page shows, so it never flashes.
const MODE_KEY = 'ui-theme';
const PALETTE_KEY = 'ui-palette';

interface ThemeState {
    mode: Mode;
    /** What is on the screen: 'system' already decided. */
    isDark: boolean;
    palette: Palette;
    setMode: (mode: Mode) => void;
    setPalette: (palette: Palette) => void;
}

const ThemeContext = createContext<ThemeState | undefined>(undefined);

function savedMode(): Mode {
    const saved = localStorage.getItem(MODE_KEY);
    return MODES.find(mode => mode === saved) ?? 'dark';
}

function savedPalette(): Palette {
    const saved = localStorage.getItem(PALETTE_KEY);
    return saved && Object.hasOwn(PALETTES, saved)
        ? saved as Palette : 'pitjob';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
    const [mode, setMode] = useState(savedMode);
    const [palette, setPalette] = useState(savedPalette);
    const [systemDark, setSystemDark] = useState(
        () => window.matchMedia('(prefers-color-scheme: dark)').matches
    );
    const isDark = mode === 'system' ? systemDark : mode === 'dark';

    useEffect(() => {
        const query = window.matchMedia('(prefers-color-scheme: dark)');
        const follow = () => setSystemDark(query.matches);
        query.addEventListener('change', follow);
        return () => query.removeEventListener('change', follow);
    }, []);

    useEffect(() => {
        const root = document.documentElement;
        root.classList.toggle('dark', isDark);
        root.classList.toggle('light', !isDark);
        root.dataset.theme = palette;
    }, [isDark, palette]);

    const value: ThemeState = {
        mode,
        isDark,
        palette,
        setMode: next => {
            localStorage.setItem(MODE_KEY, next);
            setMode(next);
        },
        setPalette: next => {
            localStorage.setItem(PALETTE_KEY, next);
            setPalette(next);
        }
    };

    return (
        <ThemeContext.Provider value={value}>
            {children}
        </ThemeContext.Provider>
    );
}

export function useTheme(): ThemeState {
    const context = useContext(ThemeContext);
    if (context === undefined) {
        throw new Error('useTheme must be used within a ThemeProvider');
    }
    return context;
}
