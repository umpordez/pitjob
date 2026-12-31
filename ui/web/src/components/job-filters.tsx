import { useEffect, useRef, useState, type ReactNode } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { areaName } from '@/lib/facts';
import type { UrlChanges } from '@/hooks/use-list-url';
import { cn } from '@/lib/utils';
import type { Contract, Hirer, Region, Seniority } from '@shared/parser/facts';
import {
    HEATS,
    POSTINGS,
    type Eligible,
    type Facet,
    type Heat,
    type JobFilters,
    type JobPage,
    type Posting,
    type Remote
} from '@shared/jobs';

export type Picked = Pick<JobFilters,
    | 'heat' | 'skill' | 'area' | 'region' | 'remote' | 'contract' | 'seniority' | 'hirer'
    | 'eligible' | 'source' | 'tag' | 'minScore' | 'favorite' | 'posting'>;

type Group = Exclude<keyof Picked, 'minScore' | 'favorite' | 'posting'>;

interface FacetList {
    key: Group;
    facets: keyof JobPage;
}

const FIRST_GROUP: FacetList = { key: 'heat', facets: 'heats' };

const GROUPS: FacetList[] = [
    { key: 'skill', facets: 'skills' },
    { key: 'area', facets: 'areas' },
    { key: 'region', facets: 'regions' },
    { key: 'remote', facets: 'remotes' },
    { key: 'eligible', facets: 'eligibles' },
    { key: 'contract', facets: 'contracts' },
    { key: 'seniority', facets: 'seniorities' },
    { key: 'hirer', facets: 'hirers' },
    { key: 'source', facets: 'sources' },
    { key: 'tag', facets: 'tags' }
];

const TEXT_PARAMS = [FIRST_GROUP, ...GROUPS].map(({ key }) => key as string).concat('posting');

export function readPicked(params: URLSearchParams): Picked {
    return {
        ...Object.fromEntries([...params].filter(([name]) => TEXT_PARAMS.includes(name))),
        minScore: Number(params.get('minScore')) || undefined,
        favorite: params.has('starred') || undefined
    };
}

export function urlOf({ favorite, ...picked }: Picked): UrlChanges {
    const none = Object.fromEntries(TEXT_PARAMS.map(name => [name, undefined]));
    return { ...none, minScore: undefined, ...picked, starred: favorite && 1 };
}

const MIN_SCORES = [78, 55];
const MAX_FACETS = 14;

function putFirst(facets: Facet[], isMine: (value: string) => boolean): Facet[] {
    return [...facets].sort((a, b) =>
        Number(isMine(b.value)) - Number(isMine(a.value)));
}

function useLabel() {
    const { t } = useTranslation();
    return (key: keyof Picked, value: string | number | boolean): string => {
        switch (key) {
            case 'minScore':
                return t('filters.scoreFrom', { score: value });
            case 'favorite':
                return t('filters.favorites');
            case 'posting':
                return t(`postings.${value as Posting}`);
            case 'heat':
                return t(`heats.${value as Heat}`);
            case 'region':
                return t(`regions.${value as Region}`);
            case 'remote':
                return t(`remote.${value as Remote}`);
            case 'eligible':
                return t(`eligible.${value as Eligible}`);
            case 'contract':
                return t(`contracts.${value as Contract}`);
            case 'seniority':
                return t(`seniorities.${value as Seniority}`);
            case 'hirer':
                return t(`hirers.${value as Hirer}`);
            case 'area':
                return areaName(t, String(value));
            default:
                return String(value);
        }
    };
}

export function FilterMenu({ page, picked, mine, myAreas, onChange }: {
    page: JobPage | undefined;
    mine: Set<string>;
    myAreas: Set<string>;
    picked: Picked;
    onChange: (picked: Picked) => void;
}) {
    const { t } = useTranslation();
    const label = useLabel();
    const [open, setOpen] = useState(false);
    const box = useRef<HTMLDivElement>(null);
    const count = Object.values(picked).filter(Boolean).length;

    useEffect(() => {
        if (!open) {
            return;
        }
        const closeOutside = (e: MouseEvent) => {
            if (!box.current?.contains(e.target as Node)) {
                setOpen(false);
            }
        };
        const closeOnEscape = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setOpen(false);
            }
        };
        window.addEventListener('mousedown', closeOutside);
        window.addEventListener('keydown', closeOnEscape);
        return () => {
            window.removeEventListener('mousedown', closeOutside);
            window.removeEventListener('keydown', closeOnEscape);
        };
    }, [open]);

    const toggle = (key: keyof Picked, value: string | number | boolean) =>
        onChange({ ...picked, [key]: picked[key] === value ? undefined : value });

    function sortFacets(key: Group, found: Facet[]): Facet[] {
        switch (key) {
            case 'heat':
                return HEATS.flatMap(heat => found.filter(({ value }) => value === heat));
            case 'skill':
                return putFirst(found, skill => mine.has(skill.toLowerCase()));
            case 'area':
                return putFirst(found, area => myAreas.has(area));
            default:
                return found;
        }
    }

    const renderGroup = ({ key, facets }: FacetList) => {
        const list = sortFacets(key, (page?.[facets] ?? []) as Facet[]);
        return list.length > 0 && (
            <FacetGroup key={key} title={t(`filters.groups.${key}`)}>
                {list.slice(0, MAX_FACETS).map(({ value, count: n }) => (
                    <Toggle
                        key={value}
                        on={picked[key] === value}
                        count={n}
                        onClick={() => toggle(key, value)}
                    >
                        {label(key, value)}
                    </Toggle>
                ))}
            </FacetGroup>
        );
    };

    return (
        <div ref={box}>
            <Button
                size="sm"
                variant="outline"
                aria-expanded={open}
                onClick={() => setOpen(!open)}
            >
                <SlidersHorizontal />
                {t('filters.title')}
                {count > 0 && <span className="tabular-nums text-primary">{count}</span>}
            </Button>
            {open && (
                <div
                    role="dialog"
                    aria-label={t('filters.title')}
                    className={cn(
                        'absolute left-3 top-full z-30 mt-1 max-h-[70vh] w-[min(92vw,44rem)]',
                        'overflow-y-auto rounded-lg border bg-popover p-5'
                    )}
                >
                    <div className="gap-x-8 sm:columns-2">
                        {renderGroup(FIRST_GROUP)}
                        <FacetGroup title={t('filters.groups.score')}>
                            {MIN_SCORES.map(score => (
                                <Toggle
                                    key={score}
                                    on={picked.minScore === score}
                                    onClick={() => toggle('minScore', score)}
                                >
                                    {label('minScore', score)}
                                </Toggle>
                            ))}
                            <Toggle
                                on={!!picked.favorite}
                                onClick={() => toggle('favorite', true)}
                            >
                                {t('filters.favorites')}
                            </Toggle>
                        </FacetGroup>
                        <FacetGroup title={t('filters.groups.posting')}>
                            {POSTINGS.map(posting => (
                                <Toggle
                                    key={posting}
                                    on={picked.posting === posting}
                                    onClick={() => toggle('posting', posting)}
                                >
                                    {label('posting', posting)}
                                </Toggle>
                            ))}
                        </FacetGroup>
                        {GROUPS.map(renderGroup)}
                    </div>
                </div>
            )}
        </div>
    );
}

function FacetGroup({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section className="mb-5 break-inside-avoid">
            <h3 className="pb-1.5 text-sm font-semibold">{title}</h3>
            <div className="flex flex-wrap gap-1.5">{children}</div>
        </section>
    );
}

function Toggle({ on, count, onClick, children }: {
    on: boolean;
    count?: number;
    onClick: () => void;
    children: ReactNode;
}) {
    return (
        <button
            type="button"
            aria-pressed={on}
            onClick={onClick}
            className={cn(
                'rounded-sm border px-2 py-0.5 text-sm hover:border-primary',
                on && 'border-primary bg-primary/10 font-medium text-primary'
            )}
        >
            {children}
            {count !== undefined && (
                <span
                    className={cn(
                        'ml-1.5 text-xs font-normal tabular-nums',
                        !on && 'text-muted-foreground'
                    )}
                >
                    {count}
                </span>
            )}
        </button>
    );
}

export function ActiveFilters({ picked, onChange }: {
    picked: Picked;
    onChange: (picked: Picked) => void;
}) {
    const { t } = useTranslation();
    const label = useLabel();
    const active = Object.entries(picked).filter(([, value]) => value) as
        [keyof Picked, string | number | boolean][];
    if (!active.length) {
        return null;
    }
    return (
        <div className="flex flex-wrap items-center gap-1.5">
            {active.map(([key, value]) => (
                <button
                    key={key}
                    type="button"
                    onClick={() => onChange({ ...picked, [key]: undefined })}
                    className={cn(
                        'inline-flex items-center gap-1 rounded-sm bg-primary/10',
                        'px-2 py-0.5 text-sm text-primary'
                    )}
                >
                    {label(key, value)}
                    <X className="h-3 w-3" aria-label={t('filters.remove')} />
                </button>
            ))}
            <button
                type="button"
                onClick={() => onChange({})}
                className="px-1 text-sm text-muted-foreground hover:text-foreground"
            >
                {t('filters.clear')}
            </button>
        </div>
    );
}
