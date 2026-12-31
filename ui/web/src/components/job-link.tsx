import { useEffect, useRef, type ComponentProps } from 'react';
import { Link } from 'react-router-dom';
import { useOpenJob, type Tab } from '@/hooks/use-open-job';

export function JobLink({ id, tab, ...rest }: {
    id: string;
    tab?: Tab;
} & Omit<ComponentProps<typeof Link>, 'to' | 'id'>) {
    const { id: openId, linkTo } = useOpenJob();
    const link = useRef<HTMLAnchorElement>(null);
    const isOpen = id === openId;

    useEffect(() => {
        if (isOpen) {
            link.current?.scrollIntoView({ block: 'nearest' });
        }
    }, [isOpen]);

    return (
        <Link
            ref={link}
            to={linkTo(id, tab)}
            aria-current={isOpen || undefined}
            {...rest}
        />
    );
}
