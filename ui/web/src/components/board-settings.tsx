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

const MAX_FOLDED = 8;
const MIN_SCORED = 20;

export function BoardSettings({ settings }: { settings: Settings }) {
    const { t } = useTranslation();
    const change = useChangeSettings();
    const { data: stats } = useSourceStats();
    const [filter, setFilter] = useState('');
    const [all, setAll] = useState(false);
    const [editing, setEditing] = useState(false);

    if (editing) {
        return <BoardsText boards={settings.boards} onClose={() => setEditing(false)} />;
    }

    const { boards } = settings;
    const following = readBoards(boards);
    const sorted = byResults(following, stats).filter(({ id }) =>
        id.toLowerCase().includes(filter.trim().toLowerCase()));
    const shown = all || filter ? sorted : sorted.slice(0, MAX_FOLDED);

    const useless = following.filter(({ id }) => {
        const found = stats?.get(id);
        return found && found.scored >= MIN_SCORED && !found.good && !found.maybe;
    });
    const uselessNames = useless.map(({ slug }) => slug).join(', ');

    function removeBoards(ids: string[], name: string) {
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
                    onClick={() => setEditing(true)}
                >
                    {t('settings.boardsText')}
                </button>
                {following.length > MAX_FOLDED && (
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
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md bg-maybe/10 p-3 text-sm">
                    <p className="min-w-0 flex-1 basis-60">
                        {t('settings.boardsUseless', {
                            count: useless.length, names: uselessNames
                        })}
                    </p>
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => removeBoards(useless.map(({ id }) => id), uselessNames)}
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
                            className="rounded-sm p-1 text-muted-foreground hover:bg-blocker/10 hover:text-blocker"
                            onClick={() => removeBoards([id], name)}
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
            {!filter && sorted.length > MAX_FOLDED && (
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

function BoardsText({ boards, onClose }: { boards: string; onClose: () => void }) {
    const { t } = useTranslation();
    const change = useChangeSettings();
    const [text, setText] = useState(boards);

    function saveBoards() {
        change.mutate({ boards: text });
        onClose();
    }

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
                <Button type="button" size="sm" onClick={saveBoards}>
                    {t('common.save')}
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={onClose}>
                    {t('settings.boardsList')}
                </Button>
            </div>
        </div>
    );
}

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
                {find.data && (find.data.length ? (
                    <ul className="divide-y border-y">
                        {find.data.map(({ id, url, jobs }) => {
                            const board = readBoard(id);
                            const followed = following.has(id.toLowerCase());
                            return (
                                <li key={id} className="flex items-center gap-3 py-2">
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
