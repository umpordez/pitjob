import { useTranslation } from 'react-i18next';
import { Stat, Tag } from '@/components/page';
import { cn, formatNumber, formatTime } from '@/lib/utils';
import type { Hunt, HuntStatus } from '@shared/hunts';

const STATUS_TONES = {
    running: 'action',
    done: 'go',
    failed: 'blocker',
    stopped: 'quiet'
} as const;

export function HuntStatusTag({ status }: { status: HuntStatus }) {
    const { t } = useTranslation();
    return <Tag tone={STATUS_TONES[status]}>{t(`huntStatus.${status}`)}</Tag>;
}

export function formatDuration(hunt: Hunt): string {
    const end = hunt.utc_finished_on ? new Date(hunt.utc_finished_on).getTime() : Date.now();
    const seconds = Math.max(0, Math.round((end - new Date(hunt.utc_created_on).getTime()) / 1000));
    return seconds < 90 ? `${seconds} s` : `${Math.round(seconds / 60)} min`;
}

export function HuntStats({ hunt }: { hunt: Hunt }) {
    const { t } = useTranslation();
    return (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Stat label={t('hunt.created')} value={formatNumber(hunt.created)} />
            <Stat label={t('hunt.scored')} value={formatNumber(hunt.scored)} />
            <Stat label={t('hunt.found')} value={formatNumber(hunt.found)} />
            <Stat label={t('hunt.took')} value={formatDuration(hunt)} />
        </div>
    );
}

export function HuntSources({ hunt }: { hunt: Hunt }) {
    const { t } = useTranslation();
    return (
        <table className="w-full text-sm">
            <thead>
                <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-3 font-normal">{t('hunt.source')}</th>
                    <th className="p-2 text-right font-normal">{t('hunt.read')}</th>
                    <th className="p-2 text-right font-normal">{t('hunt.kept')}</th>
                    <th className="p-2 font-normal">{t('hunt.error')}</th>
                </tr>
            </thead>
            <tbody>
                {hunt.sources.map(source => (
                    <tr key={source.id} className="border-b last:border-0">
                        <td className="py-2 pr-3">{source.id}</td>
                        <td className="p-2 text-right tabular-nums">{source.read}</td>
                        <td className="p-2 text-right tabular-nums">{source.kept}</td>
                        <td className="p-2 text-destructive">{source.error}</td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
}

export function HuntLog({ hunt }: { hunt: Hunt }) {
    const { t } = useTranslation();
    return (
        <ol className="space-y-1 text-sm">
            {[...hunt.log].reverse().map((line, index) => (
                <li
                    key={hunt.log.length - index}
                    className={cn('flex gap-3', line.level === 'error' && 'text-destructive')}
                >
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                        {formatTime(line.at)}
                    </span>
                    <span className="whitespace-pre-wrap break-words">{line.text}</span>
                </li>
            ))}
            {!hunt.log.length && (
                <li className="text-muted-foreground">{t('hunt.noLog')}</li>
            )}
        </ol>
    );
}
