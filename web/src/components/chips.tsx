import { useId, useState, type KeyboardEvent } from 'react';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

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
        <div className="flex flex-wrap items-center gap-1 rounded-md border bg-background p-1 focus-within:ring-2 focus-within:ring-ring">
            {value.map(chip => (
                <span
                    key={chip}
                    className="inline-flex min-w-0 items-center rounded-sm bg-accent pl-2 text-sm"
                >
                    <span className="min-w-0 break-words py-0.5">{chip}</span>
                    <button
                        type="button"
                        aria-label={t('common.removeChip', { chip })}
                        className="p-1.5 text-muted-foreground hover:text-foreground"
                        onClick={() => onChange(value.filter(c => c !== chip))}
                    >
                        <X className="h-3 w-3" />
                    </button>
                </span>
            ))}
            <input
                value={text}
                onChange={e => setText(e.target.value)}
                onKeyDown={handleKey}
                onBlur={add}
                placeholder={placeholder}
                aria-label={placeholder}
                list={listId}
                className="h-7 min-w-36 flex-1 bg-transparent px-2 text-sm outline-none placeholder:text-muted-foreground"
            />
            <datalist id={listId}>
                {suggestions.filter(s => !value.includes(s)).map(s => (
                    <option key={s} value={s} />
                ))}
            </datalist>
        </div>
    );
}
