import type { TFunction } from 'i18next';
import type en from '@/i18n/locales/en';
import type { HeatReason } from '@shared/posting/heat';

export function areaName(t: TFunction, area: string): string {
    return t(`areas.${area as keyof typeof en.areas}`, { defaultValue: area });
}

export function heatText(t: TFunction, why: HeatReason[]): string {
    return why.map(({ code, count }) => t(`heatWhy.${code}`, { count }))
        .join('. ');
}
