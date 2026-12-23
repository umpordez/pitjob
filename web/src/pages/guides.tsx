import { ExternalLink } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { PageHeader, Section, Tag } from '@/components/page';
import { useProfile } from '@/hooks/use-profile';
import { matchLocale, type Locale } from '@/i18n';
import { LANGUAGES } from '@shared/locales';

const STEPS = [
    { id: 'profile', to: '/profile' },
    { id: 'hunt', to: '/hunt' },
    { id: 'apply', to: '/jobs' },
    { id: 'follow', to: '/pipeline' }
] as const;

const SAYK: Record<Locale, string> = {
    en: 'https://sayk.umpordez.com/en',
    'pt-BR': 'https://sayk.umpordez.com',
    es: 'https://sayk.umpordez.com/es'
};

const TOPICS = [
    {
        id: 'interview',
        links: [
            { id: 'sayk', name: 'SayK', urls: SAYK },
            {
                id: 'aiCoding',
                name: 'Hello Interview',
                urls: {
                    en: 'https://www.hellointerview.com/learn/ai-coding/overview/introduction'
                }
            },
            {
                id: 'handbook',
                name: 'Tech Interview Handbook',
                urls: { en: 'https://www.techinterviewhandbook.org' }
            }
        ]
    },
    {
        id: 'abroad',
        links: [
            {
                id: 'paid',
                name: 'Dev em Dólar',
                urls: {
                    en: 'https://devemdolar.kyomei02.workers.dev/en/on-the-job/',
                    'pt-BR': 'https://devemdolar.kyomei02.workers.dev/pt/on-the-job/',
                    es: 'https://devemdolar.kyomei02.workers.dev/es/on-the-job/'
                }
            },
            {
                id: 'tax',
                name: 'TabNews',
                urls: {
                    'pt-BR': 'https://www.tabnews.com.br/andreektem/quanto-paga-de-imposto-quem-trabalha-do-brasil-para-empresa-de-fora-pf-pj-ou-llc'
                }
            },
            {
                id: 'levels',
                name: 'Levels.fyi',
                urls: { en: 'https://www.levels.fyi' }
            },
            {
                id: 'scam',
                name: 'Microsoft Security',
                urls: {
                    en: 'https://www.microsoft.com/en-us/security/blog/2026/03/11/contagious-interview-malware-delivered-through-fake-developer-job-interviews/'
                }
            }
        ]
    },
    {
        id: 'companies',
        links: [
            {
                id: 'whiteboards',
                name: 'Hiring Without Whiteboards',
                urls: { en: 'https://github.com/poteto/hiring-without-whiteboards' }
            },
            {
                id: 'remoteInTech',
                name: 'Remote In Tech',
                urls: { en: 'https://remoteintech.company' }
            }
        ]
    },
    {
        id: 'people',
        links: [
            {
                id: 'heart',
                name: 'He4rt Developers',
                urls: { 'pt-BR': 'https://heartdevs.com' }
            },
            {
                id: 'midudev',
                name: 'midudev',
                urls: { es: 'https://discord.com/invite/midudev' }
            }
        ]
    }
] as const;

type Urls = Partial<Record<Locale, string>>;

function pickUrl(
    urls: Urls, languages: Locale[]
): { locale: Locale; url: string } | null {
    for (const locale of languages) {
        const url = urls[locale];
        if (url) {
            return { locale, url };
        }
    }
    return null;
}

export default function GuidesPage() {
    const { t, i18n } = useTranslation();
    const { data: profile } = useProfile();
    const isBrazil = /bra[sz]il/i.test(profile?.location ?? '');
    const languages: Locale[] = [
        matchLocale(i18n.language), 'en', ...isBrazil ? ['pt-BR' as const] : []
    ];
    const topics = TOPICS.map(({ id, links }) => ({
        id,
        links: links.flatMap(link => {
            const found = pickUrl(link.urls, languages);
            return found ? [{ id: link.id, name: link.name, ...found }] : [];
        })
    })).filter(({ links }) => links.length);

    return (
        <div className="space-y-6">
            <PageHeader title={t('guides.title')} />

            <Section title={t('guides.start')}>
                <ol className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    {STEPS.map(({ id, to }, index) => (
                        <li key={id}>
                            <Link to={to} className="font-medium text-primary hover:underline">
                                {`${index + 1}. ${t(`guides.steps.${id}.title`)}`}
                            </Link>
                            <p className="mt-1 text-sm text-muted-foreground">
                                {t(`guides.steps.${id}.body`)}
                            </p>
                        </li>
                    ))}
                </ol>
            </Section>

            <div className="grid items-start gap-4 xl:grid-cols-2">
                {topics.map(({ id, links }) => (
                    <Section key={id} title={t(`guides.topics.${id}`)}>
                        <ul className="space-y-4">
                            {links.map(link => (
                                <li key={link.id}>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <a
                                            href={link.url}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
                                        >
                                            {link.name}
                                            <ExternalLink className="h-3.5 w-3.5" />
                                        </a>
                                        <Tag>{LANGUAGES[link.locale].name}</Tag>
                                    </div>
                                    <p className="mt-1 text-sm text-muted-foreground">
                                        {t(`guides.links.${link.id}`)}
                                    </p>
                                </li>
                            ))}
                        </ul>
                    </Section>
                ))}
            </div>
            <p className="text-sm text-muted-foreground">{t('guides.outside')}</p>
        </div>
    );
}
