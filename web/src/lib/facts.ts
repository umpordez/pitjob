import type { TFunction } from 'i18next';
import type en from '@/i18n/locales/en';
import type { HeatReason } from '@shared/heat';

/** The areas of shared/facts.ts; one typed by hand stays as it is. */
export function areaName(t: TFunction, area: string): string {
    return t(`areas.${area as keyof typeof en.areas}`, { defaultValue: area });
}

/** Why a job is hot or cold, in one line. */
export function heatText(t: TFunction, why: HeatReason[]): string {
    return why.map(({ code, count }) => t(`heatWhy.${code}`, { count }))
        .join('. ');
}
