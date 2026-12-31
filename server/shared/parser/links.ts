import { withoutStart } from './clean.js';

export type LinkKind = 'apply' | 'board' | 'site';

const APPLY_HOSTS = [
    'greenhouse.io', 'lever.co', 'ashbyhq.com', 'workable.com',
    'recruitee.com', 'smartrecruiters.com', 'bamboohr.com',
    'teamtailor.com', 'breezy.hr', 'jobvite.com', 'icims.com',
    'myworkdayjobs.com', 'gupy.io', 'inhire.app', 'rippling.com',
    'pinpointhq.com', 'gem.com', 'zohorecruit.com', 'solides.com.br',
    'careers-page.com'
];
const BOARD_HOSTS = [
    'remoteok.com', 'weworkremotely.com', 'himalayas.app', 'jobicy.com',
    'remotive.com', 'workingnomads.com', 'realworkfromanywhere.com',
    'getonbrd.com', 'ycombinator.com', 'github.com', 'linkedin.com',
    'indeed.com', 'glassdoor.com', 'wellfound.com',
    'remoterocketship.com', 'jobgether.com', 'remote.co', 'flexjobs.com',
    'ziprecruiter.com', 'builtin.com', 'programathor.com.br',
    'remotar.com.br', 'trampos.co', 'remoteyeah.com', 'cryptojobslist.com',
    'remotefirstjobs.com', 'cryptocurrencyjobs.co', 'usebraintrust.com',
    'freehire.me', 'norteremoto.app', '4dayweek.io'
];
const PAID_HOSTS = [
    'hiddenjobs.dev', 'flexjobs.com', 'jobleads.com', 'jobleads.io'
];

export const isWebUrl = (url: string): boolean => URL.canParse(url)
    && ['http:', 'https:'].includes(new URL(url).protocol);

export const hostOf = (url: string): string =>
    withoutStart(new URL(url).hostname, ['www.']);

export const isHostOf = (host: string, domains: string[]): boolean =>
    domains.some(domain => host === domain || host.endsWith(`.${domain}`));

export const pathOf = (url: string): string[] =>
    new URL(url).pathname.split('/').filter(Boolean);

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;

export const uuidIn = (text: string): string =>
    text.toLowerCase().match(UUID)?.at(-1) ?? '';

function kindOf(host: string): LinkKind {
    if (isHostOf(host, APPLY_HOSTS)) {
        return 'apply';
    }
    return isHostOf(host, BOARD_HOSTS) ? 'board' : 'site';
}

export function linkTo(url: string): { host: string; kind: LinkKind } | null {
    if (!isWebUrl(url)) {
        return null;
    }
    const host = hostOf(url);
    return { host, kind: kindOf(host) };
}

export const isPaid = (url: string): boolean =>
    isHostOf(linkTo(url)?.host ?? '', PAID_HOSTS);
