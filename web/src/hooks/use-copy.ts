import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { copyText } from '@/lib/read-file';

/** Copies a text and says so. */
export function useCopy() {
    const { t } = useTranslation();
    return async (text: string) => {
        if (await copyText(text)) {
            toast.success(t('jobs.copied'));
        } else {
            toast.error(t('jobs.copyFailed'));
        }
    };
}
