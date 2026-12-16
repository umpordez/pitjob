import { useId, type ComponentProps, type ReactNode } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/** Label + input. */
export function Field({ label, ...props }: ComponentProps<'input'> & {
    label: ReactNode;
}) {
    const id = useId();
    return (
        <div className="grid content-start gap-1.5">
            <Label htmlFor={id}>{label}</Label>
            <Input id={id} {...props} />
        </div>
    );
}

/** Label + select. */
export function SelectField<T extends string>({ label, options, value, onChange }: {
    label: ReactNode;
    options: { value: T; label: string }[];
    value: T;
    onChange: (value: T) => void;
}) {
    const id = useId();
    return (
        <div className="grid content-start gap-1.5">
            <Label htmlFor={id}>{label}</Label>
            <select
                id={id}
                value={value}
                onChange={e => onChange(e.target.value as T)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
                {options.map(option => (
                    <option key={option.value} value={option.value}>
                        {option.label}
                    </option>
                ))}
            </select>
        </div>
    );
}
