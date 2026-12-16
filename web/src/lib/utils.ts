import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { getCurrentLocale } from '@/i18n';

export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

// Formatters follow the current language.

export function formatDate(date: string | Date): string {
    return new Intl.DateTimeFormat(getCurrentLocale())
        .format(new Date(date));
}

export function formatDateTime(date: string | Date): string {
    return new Intl.DateTimeFormat(getCurrentLocale(), {
        dateStyle: 'short',
        timeStyle: 'short'
    }).format(new Date(date));
}

/** A date without a time, like "2026-12-31": same day everywhere. */
export function formatCalendarDate(date: string): string {
    return new Intl.DateTimeFormat(getCurrentLocale(), { timeZone: 'UTC' })
        .format(new Date(date));
}

/** Day + month of a calendar day, which the API sends as UTC midnight. */
export function formatDay(date: string | Date): string {
    return new Intl.DateTimeFormat(getCurrentLocale(), {
        day: '2-digit',
        month: '2-digit',
        timeZone: 'UTC'
    }).format(new Date(date));
}

export function formatTime(date: string | Date): string {
    return new Intl.DateTimeFormat(getCurrentLocale(), { timeStyle: 'medium' })
        .format(new Date(date));
}

export function formatNumber(value: number): string {
    return new Intl.NumberFormat(getCurrentLocale()).format(value);
}
