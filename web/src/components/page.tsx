import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export function PageHeader({ title, subtitle, children }: {
    title: ReactNode;
    subtitle?: ReactNode;
    /** Action buttons. */
    children?: ReactNode;
}) {
    return (
        <div className="flex flex-wrap items-end justify-between gap-4 pb-2">
            <div>
                <h1 className="text-2xl font-semibold leading-tight">{title}</h1>
                {subtitle && (
                    <p className="mt-1 max-w-[68ch] text-muted-foreground">{subtitle}</p>
                )}
            </div>
            {children}
        </div>
    );
}

/**
 * The sections of a page side by side on a big screen, and one after
 * the other on a small one: first all of `children`, then `side`.
 */
export function Columns({ side, children }: {
    side: ReactNode;
    children: ReactNode;
}) {
    return (
        <div className="grid items-start gap-4 xl:grid-cols-2">
            <div className="min-w-0 space-y-4">{children}</div>
            <div className="min-w-0 space-y-4">{side}</div>
        </div>
    );
}

/**
 * A part of a page, on a card. What goes inside is divided by lines or
 * space, never by another card.
 */
export function Section({ title, subtitle, action, children }: {
    title: ReactNode;
    subtitle?: ReactNode;
    /** Kept so callers need no change; sections carry no icon now. */
    icon?: LucideIcon;
    color?: string;
    action?: ReactNode;
    children: ReactNode;
}) {
    return (
        <section className="rounded-lg border bg-card p-5">
            <div className="flex items-start gap-3 pb-4">
                <div className="flex-1">
                    <h2 className="text-lg font-semibold leading-tight">{title}</h2>
                    {subtitle && (
                        <p className="mt-1 max-w-[68ch] text-sm text-muted-foreground">{subtitle}</p>
                    )}
                </div>
                {action}
            </div>
            {children}
        </section>
    );
}

/** A number that matters, with what it counts above. */
export function Stat({ label, value, note }: {
    label: ReactNode;
    value: ReactNode;
    note?: ReactNode;
}) {
    return (
        <div>
            <div className="text-sm text-muted-foreground">{label}</div>
            <div className="text-2xl font-semibold tabular-nums">{value}</div>
            {note && <div className="text-xs text-muted-foreground">{note}</div>}
        </div>
    );
}

const TONES = {
    go: 'bg-go/10 text-go',
    maybe: 'bg-maybe/10 text-maybe',
    blocker: 'bg-blocker/10 text-blocker',
    action: 'bg-primary/10 text-primary',
    quiet: 'bg-accent text-muted-foreground'
};

/** A short fact in color. The words say it too, never color alone. */
export function Tag({ tone = 'quiet', children }: {
    tone?: keyof typeof TONES;
    children: ReactNode;
}) {
    return (
        <span
            className={cn(
                'inline-flex items-center gap-1 whitespace-nowrap rounded-sm',
                'px-1.5 py-0.5 text-xs font-medium',
                TONES[tone]
            )}
        >
            {children}
        </span>
    );
}
