import { Copy } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Tag } from '@/components/page';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useCopy } from '@/hooks/use-copy';
import { useMcp } from '@/hooks/use-mcp';
import type { Messages } from '@/i18n';

const COMMAND = 'pitjob mcp';
const HTTP_COMMAND = 'pitjob mcp --http';
// As most AI apps keep it. The same is in `pitjob mcp --help`.
const CONFIG = JSON.stringify({
    mcpServers: { pitjob: { command: 'pitjob', args: ['mcp'] } }
}, null, 2);

/**
 * How the AI app the person already uses gets to pitjob, and what it
 * can do once there.
 */
export function McpSettings() {
    const { t } = useTranslation();
    const { data: mcp } = useMcp();
    if (!mcp) {
        return <Skeleton className="h-64" />;
    }
    const address = `http://127.0.0.1:${mcp.port}/mcp`;

    return (
        <div className="space-y-5">
            <div className="space-y-2">
                <h3 className="font-semibold">{t('mcp.command')}</h3>
                <p className="text-sm text-muted-foreground">{t('mcp.commandHint')}</p>
                <Code text={CONFIG} about={t('mcp.command')} />
                <p className="text-sm text-muted-foreground">{t('mcp.commandOnly')}</p>
                <Code text={COMMAND} about={COMMAND} />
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

/** Something to paste somewhere else, as it is. */
function Code({ text, about }: {
    text: string;
    /** What it copies, for who does not see where the button is. */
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
