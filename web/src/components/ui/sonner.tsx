import { Toaster as Sonner } from 'sonner';
import { useTheme } from '@/components/theme-provider';

export function Toaster() {
    const { theme } = useTheme();

    return (
        <Sonner
            theme={theme as 'light' | 'dark' | 'system'}
            position="bottom-center"
            className="toaster group"
            toastOptions={{
                classNames: {
                    toast: 'group toast group-[.toaster]:bg-card group-[.toaster]:text-foreground group-[.toaster]:border-border group-[.toaster]:shadow-lg',
                    description: 'group-[.toast]:text-muted-foreground',
                    actionButton: 'group-[.toast]:bg-primary group-[.toast]:text-primary-foreground',
                    cancelButton: 'group-[.toast]:bg-muted group-[.toast]:text-muted-foreground',
                    success: 'group-[.toaster]:border-go/50!',
                    error: 'group-[.toaster]:border-blocker/60!',
                    warning: 'group-[.toaster]:border-maybe/60!',
                    info: 'group-[.toaster]:border-border!'
                }
            }}
        />
    );
}
