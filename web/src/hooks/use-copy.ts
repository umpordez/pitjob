import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { copyText } from '@/lib/read-file';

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
