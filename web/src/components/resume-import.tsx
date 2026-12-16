import { useRef, useState, type KeyboardEvent } from 'react';
import { FileUp, Link as LinkIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useReadSite } from '@/hooks/use-profile';
import { readResume, RESUME_FILES } from '@/lib/read-file';
import { cn } from '@/lib/utils';

// Less than this is a scan or a page with nothing on it.
const MIN_TEXT = 50;

/** A resume from a file or from a site, given back as text. */
export function ResumeImport({ onText }: { onText: (text: string) => void }) {
    const { t } = useTranslation();
    const fileInput = useRef<HTMLInputElement>(null);
    const site = useReadSite();
    const [url, setUrl] = useState('');
    const [over, setOver] = useState(false);

    function done(text: string) {
        if (text.trim().length < MIN_TEXT) {
            toast.error(t('resumeImport.noText'));
            return;
        }
        onText(text);
    }

    async function handleFile(file: File | undefined) {
        if (!file) {
            return;
        }
        try {
            done(await readResume(file));
        } catch (err) {
            console.error('[resume] import failed', err);
            toast.error(t('resumeImport.failed'));
        }
    }

    function handleSite() {
        if (url.trim() && !site.isPending) {
            site.mutate(url.trim(), { onSuccess: done });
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
                void handleFile(e.dataTransfer.files[0]);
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
                        void handleFile(e.target.files?.[0]);
                        // The same file can be picked again.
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
                            // It can sit inside a form that saves on Enter.
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                handleSite();
                            }
                        }}
                    />
                    <Button
                        type="button"
                        variant="outline"
                        className="h-10"
                        disabled={!url.trim() || site.isPending}
                        onClick={handleSite}
                    >
                        <LinkIcon />
                        {t(site.isPending ? 'resumeImport.reading' : 'resumeImport.read')}
                    </Button>
                </div>
                <p
                    role="status"
                    className={cn('text-xs text-muted-foreground', site.error && 'text-destructive')}
                >
                    {site.error && !site.isPending
                        ? site.error.message
                        : t(site.isPending ? 'resumeImport.siteWait' : 'resumeImport.siteHint')}
                </p>
            </div>
        </div>
    );
}
