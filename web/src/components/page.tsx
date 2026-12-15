import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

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
 * A part of a page: a title over a hairline, then the content. No box
 * around it, so parts do not end up as boxes inside boxes.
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
        <section className="border-t pt-5">
            <div className="flex items-start gap-3 pb-3">
                <div className="flex-1">
                    <h2 className="font-semibold">{title}</h2>
                    {subtitle && (
                        <p className="max-w-[68ch] text-sm text-muted-foreground">{subtitle}</p>
                    )}
                </div>
                {action}
            </div>
            {children}
        </section>
    );
}
