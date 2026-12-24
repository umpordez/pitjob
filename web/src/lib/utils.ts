import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { getCurrentLocale } from '@/i18n';

export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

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

export function formatCalendarDate(date: string): string {
    return new Intl.DateTimeFormat(getCurrentLocale(), { timeZone: 'UTC' })
        .format(new Date(date));
}

export function formatDay(date: string | Date): string {
    return new Intl.DateTimeFormat(getCurrentLocale(), {
        day: '2-digit',
        month: '2-digit',
        timeZone: 'UTC'
    }).format(new Date(date));
}

export function daysUntil(day: string): number {
    const now = new Date();
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((Date.parse(day.slice(0, 10)) - today) / 86_400_000);
}

export function formatRelativeDay(day: string): string {
    return new Intl.RelativeTimeFormat(getCurrentLocale(), { numeric: 'auto' })
        .format(daysUntil(day), 'day');
}

export function dayIn(days: number): string {
    const now = new Date();
    return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + days))
        .toISOString().slice(0, 10);
}

export function formatTime(date: string | Date): string {
    return new Intl.DateTimeFormat(getCurrentLocale(), { timeStyle: 'medium' })
        .format(new Date(date));
}

function since(date: string | Date, now: number): [number, 'minute' | 'hour' | 'day'] {
    const minutes = Math.max(0, Math.round((now - new Date(date).getTime()) / 60_000));
    const hours = Math.round(minutes / 60);
    if (minutes < 60) {
        return [minutes, 'minute'];
    }
    return hours < 24 ? [hours, 'hour'] : [Math.round(hours / 24), 'day'];
}

export function formatAgo(date: string | Date, now: number): string {
    const [count, unit] = since(date, now);
    return new Intl.RelativeTimeFormat(getCurrentLocale(), { numeric: 'auto' })
        .format(-count, count ? unit : 'second');
}

export function formatAge(date: string | Date, now: number): string {
    const [count, unit] = since(date, now);
    return new Intl.NumberFormat(getCurrentLocale(), {
        style: 'unit', unit, unitDisplay: 'short'
    }).format(count);
}

export function formatNumber(value: number): string {
    return new Intl.NumberFormat(getCurrentLocale()).format(value);
}

export function isTyping(target: EventTarget | null): boolean {
    const element = target as HTMLElement | null;
    return !!element?.closest('input, textarea, select, [contenteditable], [role="dialog"]');
}
