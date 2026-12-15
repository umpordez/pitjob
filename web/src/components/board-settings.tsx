import { useState } from 'react';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { byResults, SourceTable } from '@/components/source-table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useChangeSettings, useFindBoards, useSourceStats } from '@/hooks/use-settings';
import { readBoard, readBoards, withoutBoard } from '@shared/boards';
import type { Settings } from '@shared/settings';

const FEW = 8;
// Enough read to say a company is not hiring for this profile.
const ENOUGH = 20;

/** The companies whose own job pages are read on every hunt. */
export function BoardSettings({ settings }: { settings: Settings }) {
    const { t } = useTranslation();
    const change = useChangeSettings();
    const { data: stats } = useSourceStats();
    const [filter, setFilter] = useState('');
    const [all, setAll] = useState(false);
    const [text, setText] = useState<string | null>(null);

    if (text !== null) {
        return (
            <div className="space-y-3">
                <p className="text-sm text-muted-foreground">{t('settings.boardsTextHint')}</p>
                <Textarea
                    rows={16}
                    className="text-sm"
                    aria-label={t('settings.boards')}
                    value={text}
                    onChange={e => setText(e.target.value)}
                />
                <div className="flex gap-2">
                    <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                            change.mutate({ boards: text });
                            setText(null);
                        }}
                    >
                        {t('common.save')}
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setText(null)}
                    >
                        {t('settings.boardsList')}
                    </Button>
                </div>
            </div>
        );
    }

    const { boards } = settings;
    const following = readBoards(boards);
    const sorted = byResults(following, stats).filter(({ id }) =>
        id.toLowerCase().includes(filter.trim().toLowerCase()));
    const shown = all || filter ? sorted : sorted.slice(0, FEW);

    const useless = following.filter(({ id }) => {
        const found = stats?.get(id);
        return found && found.scored >= ENOUGH && !found.good && !found.maybe;
    });

    function remove(ids: string[], name: string) {
        change.mutate({ boards: ids.reduce(withoutBoard, boards) });
        toast(t('settings.boardRemoved', { name }), {
            action: {
                label: t('common.undo'),
                onClick: () => change.mutate({ boards })
            }
        });
    }

    return (
        <div className="space-y-4">
            <AddBoard settings={settings} />
            <div className="flex flex-wrap items-center gap-3 text-sm">
                <span className="text-muted-foreground">
                    {t('settings.boardsFollowing', { count: following.length })}
                </span>
                <button
                    type="button"
                    className="text-primary hover:underline"
                    onClick={() => setText(boards)}
                >
                    {t('settings.boardsText')}
                </button>
                {following.length > FEW && (
                    <Input
                        type="search"
                        className="ml-auto h-9 w-52"
                        aria-label={t('settings.boardFilter')}
                        placeholder={t('settings.boardFilter')}
                        value={filter}
                        onChange={e => setFilter(e.target.value)}
                    />
                )}
            </div>
            {useless.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-l-2 border-maybe pl-3 text-sm">
                    <p className="min-w-0 flex-1 basis-60">
                        {t('settings.boardsUseless', {
                            count: useless.length,
                            names: useless.map(({ slug }) => slug).join(', ')
                        })}
                    </p>
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => remove(
                            useless.map(({ id }) => id),
                            useless.map(({ slug }) => slug).join(', ')
                        )}
                    >
                        {t('settings.boardsDrop')}
                    </Button>
                </div>
            )}
            {shown.length ? (
                <SourceTable
                    title={t('settings.company')}
                    stats={stats}
                    rows={shown.map(({ id, slug, url, kind }) => ({
                        id, url, name: slug, note: kind
                    }))}
                    after={({ id, name }) => (
                        <button
                            type="button"
                            aria-label={t('common.removeChip', { chip: name })}
                            className="rounded-sm p-1 text-muted-foreground hover:bg-accent hover:text-destructive"
                            onClick={() => remove([id], name)}
                        >
                            <X className="h-4 w-4" />
                        </button>
                    )}
                />
            ) : (
                <p className="text-sm text-muted-foreground">
                    {t(filter ? 'common.noResults' : 'settings.boardsEmpty')}
                </p>
            )}
            {!filter && sorted.length > FEW && (
                <button
                    type="button"
                    className="text-sm text-primary hover:underline"
                    onClick={() => setAll(!all)}
                >
                    {all
                        ? t('settings.boardFewer')
                        : t('settings.boardAll', { count: sorted.length })}
                </button>
            )}
        </div>
    );
}

/** Finds the job page of a company and shows it before following. */
function AddBoard({ settings }: { settings: Settings }) {
    const { t } = useTranslation();
    const change = useChangeSettings();
    const find = useFindBoards();
    const [text, setText] = useState('');
    const following = new Set(
        readBoards(settings.boards).map(({ id }) => id.toLowerCase())
    );
    return (
        <div className="space-y-2">
            <form
                className="flex gap-2"
                onSubmit={e => {
                    e.preventDefault();
                    find.mutate(text.trim());
                }}
            >
                <Input
                    className="h-9"
                    aria-label={t('settings.boardAdd')}
                    placeholder={t('settings.boardAdd')}
                    value={text}
                    onChange={e => setText(e.target.value)}
                />
                <Button
                    type="submit"
                    size="sm"
                    disabled={text.trim().length < 2 || find.isPending}
                >
                    {t(find.isPending ? 'settings.boardFinding' : 'settings.boardFind')}
                </Button>
            </form>
            <div role="status" className="text-sm">
                {find.error && <p className="text-destructive">{find.error.message}</p>}
                {find.data && !find.isPending && (find.data.length ? (
                    <ul className="divide-y rounded-md border bg-card">
                        {find.data.map(({ id, url, jobs }) => {
                            const board = readBoard(id);
                            const followed = following.has(id.toLowerCase());
                            return (
                                <li key={id} className="flex items-center gap-3 px-3 py-2">
                                    <a
                                        href={url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="min-w-0 flex-1 hover:underline"
                                    >
                                        <span className="font-medium">{board?.slug}</span>
                                        <span className="ml-2 text-xs text-muted-foreground">
                                            {board?.kind}
                                        </span>
                                    </a>
                                    <span className="text-muted-foreground">
                                        {t('settings.boardOpen', { count: jobs })}
                                    </span>
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        disabled={followed}
                                        onClick={() => change.mutate({
                                            boards: [settings.boards.trimEnd(), id]
                                                .filter(Boolean).join('\n')
                                        })}
                                    >
                                        {t(followed
                                            ? 'settings.boardFollowed'
                                            : 'settings.boardFollow')}
                                    </Button>
                                </li>
                            );
                        })}
                    </ul>
                ) : (
                    <p className="text-muted-foreground">
                        {t('settings.boardNone', { text: find.variables })}
                    </p>
                ))}
            </div>
        </div>
    );
}
