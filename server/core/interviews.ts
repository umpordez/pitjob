import {
    employerOf, plainName, type Interview
} from '../../shared/company.js';
import { linkTo } from '../../shared/facts.js';
import type { Job } from '../../shared/jobs.js';
import { getText } from './sources/http.js';

const LIST = 'https://raw.githubusercontent.com/poteto/'
    + 'hiring-without-whiteboards/main/README.md';
const A_DAY = 24 * 60 * 60 * 1000;
const TRY_AGAIN = 10 * 60 * 1000;

const ENTRY = /^- \[([^\]\n]+)\]\((https?:[^)\s]+)\) *\|[^|\n]*\| *(\S.*)$/gm;
const LINK = /\[([^\]]+)\]\([^)]*\)/g;

let list: Interview[] = [];
let goodUntil = 0;
let reading: Promise<Interview[]> | undefined;

export function parseInterviews(text: string): Interview[] {
    return [...text.matchAll(ENTRY)].map(
        ([, company = '', url = '', steps = '']) => ({
            company, url, steps: steps.replace(LINK, '$1').trim()
        })
    );
}

const isWithin = (host: string, site: string) =>
    host === site || host.endsWith(`.${site}`);

function isOther(listed: string, known: string): boolean {
    const [one, other] = [linkTo(listed), linkTo(known)];
    return one?.kind === 'site' && other?.kind === 'site'
        && !isWithin(one.host, other.host) && !isWithin(other.host, one.host);
}

export function interviewIn(
    interviews: Interview[],
    job: Pick<Job, 'company' | 'company_site' | 'client'>
): Interview | null {
    const { name, site } = employerOf(job);
    const wanted = plainName(name);
    return interviews.find(({ company, url }) =>
        !!wanted && plainName(company) === wanted && !isOther(url, site)
    ) ?? null;
}

async function readList(): Promise<Interview[]> {
    try {
        list = parseInterviews(
            await getText(LIST, new AbortController().signal)
        );
        goodUntil = Date.now() + A_DAY;
    } catch (err) {
        console.error('[interviews] the list did not come', err);
        goodUntil = Date.now() + TRY_AGAIN;
    }
    return list;
}

export async function interviewAt(job: Job): Promise<Interview | null> {
    if (Date.now() >= goodUntil) {
        reading ??= readList().finally(() => {
            reading = undefined;
        });
        await reading;
    }
    return interviewIn(list, job);
}
