import type { TFunction } from 'i18next';
import {
    ArrowRight,
    ExternalLink,
    Globe,
    ListChecks,
    Mic,
    Plus,
    Search,
    Sparkles,
    Star,
    type LucideIcon
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { linkTo } from '@shared/facts';
import type { HistoryEntry, HistoryKind } from '@shared/history';

const ICONS: Record<HistoryKind, LucideIcon> = {
    opened: ExternalLink,
    site: Globe,
    status: ArrowRight,
    favorite: Star,
    wrote: Sparkles,
    researched: Search,
    added: Plus,
    practice: Mic,
    practiced: ListChecks
};

/** What was done, in one line. */
function entryText(t: TFunction, entry: HistoryEntry): string {
    switch (entry.kind) {
        case 'opened':
        case 'site':
            return t(`history.kinds.${entry.kind}`, {
                host: linkTo(entry.detail.url)?.host ?? entry.detail.url
            });
        case 'status':
            return t('history.kinds.status', {
                from: t(`status.${entry.detail.from}`),
                to: t(`status.${entry.detail.to}`)
            });
        case 'favorite':
            return t(`history.kinds.${entry.detail.on ? 'favorite' : 'unfavorite'}`);
        case 'wrote':
            return t('history.kinds.wrote', {
                text: t(`kit.texts.${entry.detail.text}`)
            });
        default:
            return t(`history.kinds.${entry.kind}`);
    }
}

/** One thing the person did with a job. The page says which job and when. */
export function Entry({ entry }: { entry: HistoryEntry }) {
    const { t } = useTranslation();
    const Icon = ICONS[entry.kind];
    return (
        <span className="inline-flex min-w-0 items-center gap-2">
            <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="truncate">{entryText(t, entry)}</span>
        </span>
    );
}
