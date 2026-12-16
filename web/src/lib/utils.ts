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

/** How long since then, in the largest unit that fits. */
function since(date: string | Date, now: number): [number, 'minute' | 'hour' | 'day'] {
    const minutes = Math.max(0, Math.round((now - new Date(date).getTime()) / 60_000));
    const hours = Math.round(minutes / 60);
    if (minutes < 60) {
        return [minutes, 'minute'];
    }
    return hours < 24 ? [hours, 'hour'] : [Math.round(hours / 24), 'day'];
}

/** "12 minutes ago", "yesterday". Under a minute it is "now". */
export function formatAgo(date: string | Date, now: number): string {
    const [count, unit] = since(date, now);
    return new Intl.RelativeTimeFormat(getCurrentLocale(), { numeric: 'auto' })
        .format(-count, count ? unit : 'second');
}

/** "12 min", for where there is no room. */
export function formatAge(date: string | Date, now: number): string {
    const [count, unit] = since(date, now);
    return new Intl.NumberFormat(getCurrentLocale(), {
        style: 'unit', unit, unitDisplay: 'short'
    }).format(count);
}

export function formatNumber(value: number): string {
    return new Intl.NumberFormat(getCurrentLocale()).format(value);
}
