import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

const PANELS = {
    go: ['bg-go/10', 'text-go'],
    maybe: ['bg-maybe/10', 'text-maybe'],
    blocker: ['bg-blocker/10', 'text-blocker'],
    action: ['bg-primary/10', 'text-primary']
};

export function Panel({ tone, icon: Icon, title, children }: {
    tone: keyof typeof PANELS;
    icon: LucideIcon;
    title: string;
    children: ReactNode;
}) {
    const [tint, color] = PANELS[tone];
    return (
        <section className={cn('rounded-lg p-4', tint)}>
            <h3 className={cn('flex items-center gap-2 pb-2 font-semibold', color)}>
                <Icon className="h-4 w-4 shrink-0" />
                {title}
            </h3>
            {children}
        </section>
    );
}

export function Points({ points, ...panel }: {
    tone: 'go' | 'maybe';
    icon: LucideIcon;
    title: string;
    points: string[];
}) {
    return points.length > 0 && (
        <Panel {...panel}>
            <ul className="space-y-1.5">
                {points.map(point => (
                    <li key={point} className="flex gap-2">
                        <span className={cn('font-semibold', PANELS[panel.tone][1])}>
                            {panel.tone === 'go' ? '+' : '−'}
                        </span>
                        {point}
                    </li>
                ))}
            </ul>
        </Panel>
    );
}
