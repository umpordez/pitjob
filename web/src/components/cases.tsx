import { useId } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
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
    const edit = (at: number, changes: Partial<Case>) =>
        onChange(value.map((one, index) => index === at ? { ...one, ...changes } : one));

    // Areas in the order they first show, each with its rows.
    const groups = new Map<string, number[]>();
    value.forEach((one, at) => {
        const area = one.area.trim();
        groups.set(area, [...groups.get(area) ?? [], at]);
    });

    return (
        <section className="space-y-3">
            <div className="flex flex-wrap items-end gap-2">
                <div className="flex-1">
                    <h2 className="text-sm font-medium leading-none">{t('profile.cases')}</h2>
                    <p className="mt-1 text-xs text-muted-foreground">{t('profile.casesHint')}</p>
                </div>
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onChange([...value, { area: '', title: '', text: '' }])}
                >
                    <Plus />
                    {t('profile.caseAdd')}
                </Button>
            </div>
            <datalist id={listId}>
                {AREA_NAMES.map(area => <option key={area} value={area} />)}
            </datalist>
            {value.length === 0 && (
                <p className="text-sm text-muted-foreground">{t('profile.casesEmpty')}</p>
            )}
            {[...groups].map(([area, rows]) => (
                <div key={area} className="space-y-3 border-l-2 pl-3">
                    <p className="text-sm text-muted-foreground">
                        {area || t('profile.caseNoArea')}
                    </p>
                    {rows.map(at => (
                        // The area is typed loose: a new key when rows shift
                        // keeps each input with its own row.
                        <div key={`${at}:${value.length}`} className="space-y-2">
                            <div className="flex gap-2">
                                <Input
                                    className="w-44 shrink-0"
                                    list={listId}
                                    aria-label={t('profile.caseArea')}
                                    placeholder={t('profile.caseAreaHint')}
                                    // Typed in place, the row would move at each key.
                                    defaultValue={value[at].area}
                                    onBlur={e => edit(at, { area: e.target.value.trim() })}
                                />
                                <Input
                                    aria-label={t('profile.caseTitle')}
                                    placeholder={t('profile.caseTitleHint')}
                                    value={value[at].title}
                                    onChange={e => edit(at, { title: e.target.value })}
                                />
                                <Button
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    aria-label={t('profile.caseRemove')}
                                    onClick={() => onChange(
                                        value.filter((_, index) => index !== at)
                                    )}
                                >
                                    <Trash2 />
                                </Button>
                            </div>
                            <Textarea
                                rows={3}
                                aria-label={t('profile.caseText')}
                                placeholder={t('profile.caseText')}
                                value={value[at].text}
                                onChange={e => edit(at, { text: e.target.value })}
                            />
                        </div>
                    ))}
                </div>
            ))}
        </section>
    );
}
