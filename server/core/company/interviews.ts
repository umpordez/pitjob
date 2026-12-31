import {
    employerOf, plainName, type Interview
} from '#shared/company.js';
import { linkTo } from '#shared/posting/facts.js';
import type { Job } from '#shared/jobs.js';
import { readHtml } from '../web/page.js';
import { getText } from '../web/http.js';

const LIST_URL = 'https://raw.githubusercontent.com/poteto/'
    + 'hiring-without-whiteboards/main/README.md';
const GOOD_FOR = 24 * 60 * 60 * 1000;
const RETRY_AFTER = 10 * 60 * 1000;

const LIST_ENTRY =
    /^- \[([^\]\n]+)\]\((https?:[^)\s]+)\) *\|[^|\n]*\| *(\S.*)$/gm;
const MARKDOWN_LINK = /\[([^\]]+)\]\([^)]*\)/g;

let list: Interview[] = [];
let goodUntil = 0;
let reading: Promise<Interview[]> | undefined;

export function parseInterviews(text: string): Interview[] {
    return [...text.matchAll(LIST_ENTRY)].map(
        ([, company = '', url = '', steps = '']) => ({
            company, url, steps: steps.replace(MARKDOWN_LINK, '$1').trim()
        })
    );
}

const isWithin = (host: string, site: string) =>
    host === site || host.endsWith(`.${site}`);

export function isSameSite(one: string, other: string): boolean {
    const [a, b] = [linkTo(one)?.host, linkTo(other)?.host];
    return !!a && !!b && (isWithin(a, b) || isWithin(b, a));
}

export const mayBeOther = (listed: string, known: string): boolean =>
    linkTo(listed)?.kind === 'site' && linkTo(known)?.kind === 'site'
    && !isSameSite(listed, known);

export function interviewNamed(
    interviews: Interview[], name: string
): Interview | null {
    const wanted = plainName(name);
    return interviews.find(({ company }) =>
        !!wanted && plainName(company) === wanted) ?? null;
}

async function readList(): Promise<Interview[]> {
    try {
        list = parseInterviews(
            await getText(LIST_URL, new AbortController().signal)
        );
        goodUntil = Date.now() + GOOD_FOR;
    } catch (err) {
        console.error('[interviews] the list did not come', err);
        goodUntil = Date.now() + RETRY_AFTER;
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
    const { name, site } = employerOf(job);
    const interview = interviewNamed(list, name);
    if (!interview || !mayBeOther(interview.url, site)) {
        return interview;
    }
    const page = await readHtml(new URL(interview.url).origin);
    return page && isSameSite(page.url, site) ? interview : null;
}
