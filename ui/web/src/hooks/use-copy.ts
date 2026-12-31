import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

async function copyText(text: string | Promise<string>): Promise<boolean> {
    try {
        await (typeof text === 'string'
            ? navigator.clipboard.writeText(text)
            : navigator.clipboard.write([new ClipboardItem({
                'text/plain': text.then(made => new Blob([made], { type: 'text/plain' }))
            })]));
        return true;
    } catch (err) {
        console.error('[copy] failed', err);
        return false;
    }
}

export function useCopy() {
    const { t } = useTranslation();
    return async (text: string | Promise<string>): Promise<boolean> => {
        const copied = await copyText(text);
        if (copied) {
            toast.success(t('jobs.copied'));
        } else {
            toast.error(t('jobs.copyFailed'));
        }
        return copied;
    };
}
