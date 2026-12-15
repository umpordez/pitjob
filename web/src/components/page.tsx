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
        <div className="flex items-center justify-between gap-4">
            <div>
                <h1 className="text-2xl font-bold">{title}</h1>
                {subtitle && (
                    <p className="text-muted-foreground text-sm mt-1">{subtitle}</p>
                )}
            </div>
            {children}
        </div>
    );
}

const ICON_COLORS = {
    gray: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400',
    blue: 'bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400',
    green: 'bg-green-100 text-green-600 dark:bg-green-900/30 dark:text-green-400',
    purple: 'bg-purple-100 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400',
    amber: 'bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400'
};

export type IconColor = keyof typeof ICON_COLORS;

export function ColorIcon({ icon: Icon, color }: {
    icon: LucideIcon;
    color: IconColor;
}) {
    return (
        <div className={cn('p-2 rounded-md', ICON_COLORS[color])}>
            <Icon className="h-4 w-4" />
        </div>
    );
}

/** Bordered box with a title row. */
export function Section({ title, subtitle, icon, color = 'gray', action, children }: {
    title: ReactNode;
    subtitle?: ReactNode;
    icon?: LucideIcon;
    color?: IconColor;
    action?: ReactNode;
    children: ReactNode;
}) {
    return (
        <section className="rounded-lg border">
            <div className="p-4 border-b flex items-center gap-3">
                {icon && <ColorIcon icon={icon} color={color} />}
                <div className="flex-1">
                    <h2 className="font-semibold">{title}</h2>
                    {subtitle && (
                        <p className="text-xs text-muted-foreground">{subtitle}</p>
                    )}
                </div>
                {action}
            </div>
            {children}
        </section>
    );
}

export function StatCard({ label, icon, color, children }: {
    label: ReactNode;
    icon: LucideIcon;
    color: IconColor;
    children: ReactNode;
}) {
    return (
        <div className="rounded-lg border p-4">
            <div className="flex items-center justify-between">
                <p className="text-sm text-muted-foreground">{label}</p>
                <ColorIcon icon={icon} color={color} />
            </div>
            <div className="mt-2">{children}</div>
        </div>
    );
}
