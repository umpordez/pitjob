import { useId, useState } from 'react';
import { ChevronRight, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Section } from '@/components/page';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { areaName } from '@/lib/facts';
import { cn } from '@/lib/utils';
import { AREA_NAMES } from '@shared/facts';
import type { Case } from '@shared/profile';

/**
 * Things done, grouped by area as they are typed. Each keeps its
 * place in the list, so a row does not jump while its area changes.
 */
export function Cases({ value, onChange }: {
    value: Case[];
    onChange: (value: Case[]) => void;
}) {
    const { t } = useTranslation();
    const listId = useId();
    const [open, setOpen] = useState<number | null>(null);
    const edit = (at: number, changes: Partial<Case>) =>
        onChange(value.map((one, index) => index === at ? { ...one, ...changes } : one));

    // Areas in the order they first show, each with its rows.
    const groups = new Map<string, number[]>();
    value.forEach((one, at) => {
        const area = one.area.trim();
        groups.set(area, [...groups.get(area) ?? [], at]);
    });

    function handleAdd() {
        onChange([...value, { area: '', title: '', text: '' }]);
        setOpen(value.length);
    }

    function handleRemove(at: number) {
        onChange(value.filter((_, index) => index !== at));
        setOpen(null);
    }

    return (
        <Section
            title={t('profile.cases')}
            subtitle={t('profile.casesHint')}
            action={(
                <Button type="button" size="sm" variant="outline" onClick={handleAdd}>
                    <Plus />
                    {t('profile.caseAdd')}
                </Button>
            )}
        >
            <datalist id={listId}>
                {AREA_NAMES.map(area => (
                    <option key={area} value={area} label={areaName(t, area)} />
                ))}
            </datalist>
            {value.length === 0 && (
                <p className="text-sm text-muted-foreground">{t('profile.casesEmpty')}</p>
            )}
            <div className="space-y-4">
                {[...groups].map(([area, rows]) => (
                    <div key={area}>
                        <h3 className="pb-1 text-sm text-primary">
                            {area ? areaName(t, area) : t('profile.caseNoArea')}
                        </h3>
                        {rows.map(at => (
                            // The area is typed loose: a new key when rows shift
                            // keeps each input with its own row.
                            <CaseRow
                                key={`${at}:${value.length}`}
                                value={value[at]}
                                open={open === at}
                                listId={listId}
                                onToggle={() => setOpen(open === at ? null : at)}
                                onChange={changes => edit(at, changes)}
                                onRemove={() => handleRemove(at)}
                            />
                        ))}
                    </div>
                ))}
            </div>
        </Section>
    );
}

/** Read as a title and two lines; a click opens its fields. */
function CaseRow({ value, open, listId, onToggle, onChange, onRemove }: {
    value: Case;
    open: boolean;
    listId: string;
    onToggle: () => void;
    onChange: (changes: Partial<Case>) => void;
    onRemove: () => void;
}) {
    const { t } = useTranslation();
    return (
        <div>
            <div className="flex items-start">
                <button
                    type="button"
                    aria-expanded={open}
                    onClick={onToggle}
                    className="-ml-2 flex min-w-0 flex-1 items-start gap-1.5 rounded-md p-2 text-left text-sm hover:bg-accent"
                >
                    <ChevronRight
                        className={cn('mt-0.5 h-4 w-4 shrink-0', open && 'rotate-90')}
                    />
                    <span className="min-w-0">
                        <span className="block break-words font-medium">
                            {value.title || t('profile.caseTitle')}
                        </span>
                        {!open && value.text && (
                            <span className="line-clamp-2 text-muted-foreground">
                                {value.text}
                            </span>
                        )}
                    </span>
                </button>
                <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-9 w-9 text-muted-foreground"
                    title={t('profile.caseRemove')}
                    aria-label={t('profile.caseRemove')}
                    onClick={onRemove}
                >
                    <Trash2 />
                </Button>
            </div>
            {open && (
                <div className="grid gap-2 pb-3 pl-5 pt-1 sm:grid-cols-[11rem_1fr]">
                    <Input
                        list={listId}
                        aria-label={t('profile.caseArea')}
                        placeholder={t('profile.caseAreaHint')}
                        // Typed in place, the row would move at each key.
                        defaultValue={value.area}
                        onBlur={e => onChange({ area: e.target.value.trim() })}
                    />
                    <Input
                        aria-label={t('profile.caseTitle')}
                        placeholder={t('profile.caseTitleHint')}
                        value={value.title}
                        onChange={e => onChange({ title: e.target.value })}
                    />
                    <Textarea
                        rows={3}
                        className="sm:col-span-2"
                        aria-label={t('profile.caseText')}
                        placeholder={t('profile.caseText')}
                        value={value.text}
                        onChange={e => onChange({ text: e.target.value })}
                    />
                </div>
            )}
        </div>
    );
}
