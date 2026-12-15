import { useId, useState, type KeyboardEvent } from 'react';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/input';

/** A list of short texts: type and press Enter to add, x to remove. */
export function ChipInput({ value, onChange, placeholder, suggestions = [] }: {
    value: string[];
    onChange: (value: string[]) => void;
    placeholder: string;
    suggestions?: string[];
}) {
    const { t } = useTranslation();
    const listId = useId();
    const [text, setText] = useState('');

    function add() {
        const chip = text.trim();
        if (chip && !value.includes(chip)) {
            onChange([...value, chip]);
        }
        setText('');
    }

    function handleKey(e: KeyboardEvent<HTMLInputElement>) {
        if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            add();
        } else if (e.key === 'Backspace' && !text && value.length) {
            onChange(value.slice(0, -1));
        }
    }

    return (
        <div className="space-y-2">
            {value.length > 0 && (
                <div className="flex flex-wrap gap-1">
                    {value.map(chip => (
                        <span
                            key={chip}
                            className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs"
                        >
                            {chip}
                            <button
                                type="button"
                                aria-label={t('common.removeChip', { chip })}
                                className="text-muted-foreground hover:text-foreground"
                                onClick={() => onChange(value.filter(c => c !== chip))}
                            >
                                <X className="h-3 w-3" />
                            </button>
                        </span>
                    ))}
                </div>
            )}
            <Input
                value={text}
                onChange={e => setText(e.target.value)}
                onKeyDown={handleKey}
                onBlur={add}
                placeholder={placeholder}
                aria-label={placeholder}
                list={listId}
                className="h-9"
            />
            <datalist id={listId}>
                {suggestions.filter(s => !value.includes(s)).map(s => (
                    <option key={s} value={s} />
                ))}
            </datalist>
        </div>
    );
}
