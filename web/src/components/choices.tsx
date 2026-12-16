import { cn } from '@/lib/utils';

/** A row of buttons where one is always on. */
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
                <button
                    key={option.value}
                    type="button"
                    aria-pressed={option.value === value}
                    onClick={() => onChange(option.value)}
                    className={cn(
                        'h-9 rounded-md border px-3 text-sm',
                        option.value === value
                            ? 'border-primary bg-primary/10 font-medium text-primary'
                            : 'hover:bg-accent'
                    )}
                >
                    {option.label}
                </button>
            ))}
        </div>
    );
}
