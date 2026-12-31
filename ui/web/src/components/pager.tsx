import { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { withChanges, type UrlChanges } from '@/hooks/use-list-url';
import { cn } from '@/lib/utils';
import type { Page } from '@shared/page';

const SIZE = 'h-8 min-w-8 px-2 tabular-nums';

function pagesNear(page: number, last: number): number[] {
    const near = [1, page - 1, page, page + 1, last];
    return [...new Set(near)].filter(one => one >= 1 && one <= last);
}

export function Pager({ data: { page, totalPages }, keep, className }: {
    data: Pick<Page<unknown>, 'page' | 'totalPages'>;
    keep?: UrlChanges;
    className?: string;
}) {
    const { t } = useTranslation();
    const [params] = useSearchParams();
    const nav = useRef<HTMLElement>(null);
    const last = Math.max(1, totalPages);
    const linkTo = (to: number) => `?${withChanges(params, {
        ...keep, job: undefined, page: to > 1 && to
    })}`;

    useEffect(() => {
        nav.current?.closest('main')?.scrollTo(0, 0);
    }, [page]);

    if (page > last) {
        return <Navigate to={linkTo(last)} replace />;
    }
    if (last === 1) {
        return null;
    }
    const pages = pagesNear(page, last);
    return (
        <nav
            ref={nav}
            aria-label={t('common.pages')}
            className={cn('flex items-center justify-center gap-1 text-sm', className)}
        >
            <Step
                icon={ChevronLeft}
                label={t('common.previousPage')}
                to={page > 1 && linkTo(page - 1)}
            />
            {pages.map((one, index) => (
                <span key={one} className="flex items-center gap-1">
                    {one - (pages[index - 1] ?? 0) > 1 && (
                        <span className="text-muted-foreground">{'…'}</span>
                    )}
                    <Button
                        asChild
                        variant={one === page ? 'secondary' : 'ghost'}
                        className={SIZE}
                    >
                        <Link
                            to={linkTo(one)}
                            aria-label={t('common.page', { page: one })}
                            aria-current={one === page ? 'page' : undefined}
                        >
                            {one}
                        </Link>
                    </Button>
                </span>
            ))}
            <Step
                icon={ChevronRight}
                label={t('common.nextPage')}
                to={page < last && linkTo(page + 1)}
            />
        </nav>
    );
}

function Step({ icon: Icon, label, to }: {
    icon: LucideIcon;
    label: string;
    to: string | false;
}) {
    if (!to) {
        return (
            <Button disabled variant="ghost" className={SIZE} aria-label={label}><Icon /></Button>
        );
    }
    return (
        <Button asChild variant="ghost" className={SIZE}>
            <Link to={to} aria-label={label}><Icon /></Link>
        </Button>
    );
}
