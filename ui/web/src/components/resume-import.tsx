import { useRef, useState, type KeyboardEvent } from 'react';
import { FileUp, Link as LinkIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useReadSite } from '@/hooks/use-profile';
import { readResume, RESUME_FILES } from '@/lib/read-file';
import { cn } from '@/lib/utils';

const MIN_RESUME_CHARS = 50;

export function ResumeImport({ onText }: { onText: (text: string) => void }) {
    const { t } = useTranslation();
    const fileInput = useRef<HTMLInputElement>(null);
    const site = useReadSite();
    const [url, setUrl] = useState('');
    const [over, setOver] = useState(false);

    function importText(text: string) {
        if (text.trim().length < MIN_RESUME_CHARS) {
            toast.error(t('resumeImport.noText'));
            return;
        }
        onText(text);
    }

    async function importFile(file: File | undefined) {
        if (!file) {
            return;
        }
        try {
            importText(await readResume(file));
        } catch (err) {
            console.error('[resume] import failed', err);
            toast.error(t('resumeImport.failed'));
        }
    }

    function importSite() {
        if (url.trim() && !site.isPending) {
            site.mutate(url.trim(), { onSuccess: importText });
        }
    }

    return (
        <div
            onDragOver={e => {
                e.preventDefault();
                setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={e => {
                e.preventDefault();
                setOver(false);
                void importFile(e.dataTransfer.files[0]);
            }}
            className={cn(
                'grid gap-4 rounded-md sm:grid-cols-2',
                over && 'bg-primary/10 outline-2 outline-dashed outline-offset-8 outline-primary'
            )}
        >
            <div className="space-y-2">
                <p className="text-sm font-medium">{t('resumeImport.file')}</p>
                <input
                    ref={fileInput}
                    type="file"
                    accept={RESUME_FILES}
                    className="hidden"
                    onChange={e => {
                        void importFile(e.target.files?.[0]);
                        e.target.value = '';
                    }}
                />
                <Button
                    type="button"
                    variant="outline"
                    onClick={() => fileInput.current?.click()}
                >
                    <FileUp />
                    {t('resumeImport.choose')}
                </Button>
                <p className="text-xs text-muted-foreground">{t('resumeImport.fileHint')}</p>
            </div>
            <div className="space-y-2">
                <p className="text-sm font-medium">{t('resumeImport.site')}</p>
                <div className="flex gap-2">
                    <Input
                        aria-label={t('resumeImport.site')}
                        inputMode="url"
                        placeholder="yourname.dev"
                        value={url}
                        onChange={e => setUrl(e.target.value)}
                        onKeyDown={(e: KeyboardEvent) => {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                importSite();
                            }
                        }}
                    />
                    <Button
                        type="button"
                        variant="outline"
                        className="h-10"
                        disabled={!url.trim() || site.isPending}
                        onClick={importSite}
                    >
                        <LinkIcon />
                        {t(site.isPending ? 'resumeImport.reading' : 'resumeImport.read')}
                    </Button>
                </div>
                <p
                    role="status"
                    className={cn('text-xs text-muted-foreground', site.error && 'text-destructive')}
                >
                    {site.error
                        ? site.error.message
                        : t(site.isPending ? 'resumeImport.siteWait' : 'resumeImport.siteHint')}
                </p>
            </div>
        </div>
    );
}
