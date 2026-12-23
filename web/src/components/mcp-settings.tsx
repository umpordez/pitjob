import { Copy } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Tag } from '@/components/page';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useCopy } from '@/hooks/use-copy';
import { useMcp } from '@/hooks/use-mcp';
import type { Messages } from '@/i18n';
import { asConfig, asLine } from '@shared/mcp';

const HTTP_COMMAND = 'pitjob mcp --http';

export function McpSettings() {
    const { t } = useTranslation();
    const { data: mcp } = useMcp();
    if (!mcp) {
        return <Skeleton className="h-64" />;
    }
    const address = `http://127.0.0.1:${mcp.port}/mcp`;
    const line = asLine([mcp.command, ...mcp.args]);

    return (
        <div className="space-y-5">
            <div className="space-y-2">
                <h3 className="font-semibold">{t('mcp.command')}</h3>
                <p className="text-sm text-muted-foreground">{t('mcp.commandHint')}</p>
                <Code text={asConfig(mcp.command, mcp.args)} about={t('mcp.command')} />
                <p className="text-sm text-muted-foreground">{t('mcp.commandOnly')}</p>
                <Code text={line} about={t('mcp.commandOnly')} />
                <p className="text-sm text-muted-foreground">{t('mcp.ask')}</p>
            </div>

            <div className="space-y-2">
                <h3 className="flex flex-wrap items-center gap-2 font-semibold">
                    {t('mcp.address')}
                    <Tag tone={mcp.up ? 'go' : 'quiet'}>{t(mcp.up ? 'mcp.up' : 'mcp.down')}</Tag>
                </h3>
                <p className="text-sm text-muted-foreground">
                    {t(mcp.up ? 'mcp.upHint' : 'mcp.downHint')}
                </p>
                <Code
                    text={mcp.up ? address : HTTP_COMMAND}
                    about={t('mcp.address')}
                />
                <p className="text-sm text-muted-foreground">{t('mcp.onlyHere')}</p>
            </div>

            <div className="space-y-2">
                <h3 className="font-semibold">{t('mcp.can', { count: mcp.tools.length })}</h3>
                <p className="text-sm text-muted-foreground">{t('mcp.canHint')}</p>
                <ul className="divide-y text-sm">
                    {mcp.tools.map(({ name, changes }) => (
                        <li key={name} className="flex items-baseline gap-3 py-1.5">
                            <span className="min-w-0 flex-1">
                                {t(`mcp.tools.${name as keyof Messages['mcp']['tools']}`, {
                                    defaultValue: name
                                })}
                                {' '}
                                <code className="whitespace-nowrap text-xs text-muted-foreground">
                                    {name}
                                </code>
                            </span>
                            <Tag tone={changes ? 'maybe' : 'quiet'}>
                                {t(changes ? 'mcp.changes' : 'mcp.reads')}
                            </Tag>
                        </li>
                    ))}
                </ul>
            </div>
        </div>
    );
}

function Code({ text, about }: {
    text: string;
    about: string;
}) {
    const { t } = useTranslation();
    const copy = useCopy();
    return (
        <div className="flex items-start gap-2 rounded-md bg-accent p-3">
            <pre className="min-w-0 flex-1 overflow-x-auto text-xs leading-relaxed">
                <code>{text}</code>
            </pre>
            <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label={`${t('jobs.copy')}: ${about}`}
                onClick={() => void copy(text)}
            >
                <Copy />
                {t('jobs.copy')}
            </Button>
        </div>
    );
}
