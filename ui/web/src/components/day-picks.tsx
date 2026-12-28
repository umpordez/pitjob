import { Choices } from '@/components/choices';
import { Input } from '@/components/ui/input';
import { dayIn, daysUntil, formatRelativeDay } from '@/lib/utils';

const DAYS = [1, 3, 7, 14];

export function DayPicks({ label, value, onChange }: {
    label: string;
    value: string;
    onChange: (day: string) => void;
}) {
    return (
        <div className="flex flex-wrap gap-2">
            <Choices
                label={label}
                options={DAYS.map(dayIn).map(day => ({
                    value: day, label: formatRelativeDay(day)
                }))}
                value={value}
                onChange={day => onChange(day === value ? '' : day)}
            />
            <Input
                key={value}
                type="date"
                aria-label={label}
                min={dayIn(0)}
                defaultValue={value}
                className="h-9 w-40"
                onChange={e => {
                    const day = e.target.value;
                    if (day && daysUntil(day) >= 0) {
                        onChange(day);
                    }
                }}
            />
        </div>
    );
}
