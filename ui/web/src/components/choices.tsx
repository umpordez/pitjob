import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function Choices<T extends string | number>({
    label, options, value, onChange
}: {
    label: string;
    options: { value: T; label: string }[];
    value: T;
    onChange: (value: T) => void;
}) {
    return (
        <div role="group" aria-label={label} className="flex flex-wrap gap-2">
            {options.map(option => (
                <Choice
                    key={option.value}
                    picked={option.value === value}
                    onClick={() => onChange(option.value)}
                >
                    {option.label}
                </Choice>
            ))}
        </div>
    );
}

export function Choice({ picked, onClick, children }: {
    picked: boolean;
    onClick: () => void;
    children: ReactNode;
}) {
    return (
        <button
            type="button"
            aria-pressed={picked}
            onClick={onClick}
            className={cn(
                'h-9 rounded-md border px-3 text-sm',
                picked
                    ? 'border-primary bg-primary/10 font-medium text-primary'
                    : 'hover:bg-accent'
            )}
        >
            {children}
        </button>
    );
}
