import { sealed } from '#core/prompts/index.js';
import type { readLinks } from '#core/crawler/page.js';
import type { Hit } from './base-search-api.js';

type Page = NonNullable<Awaited<ReturnType<typeof readLinks>>>;

interface Finding {
    turn: number;
    text: string;
}

const MAX_OLD_CHARS = 1200;

const addressesIn = (text: string): string[] =>
    (text.match(/https?:\/\/[^\s"'<>)\]]+/g) ?? [])
        .map(url => url.replace(/[.,;:]+$/, ''));

const lineOf = ({ title, url, text, date }: Hit): string =>
    `- ${title}${date && ` (${date})`}\n  ${url}\n  ${text}`;

function textOf({ text, links }: Page): string {
    const lines = links.map(link => `- ${link.text}: ${link.url}`);
    return `${text}\n\nLinks on it:\n${lines.join('\n')}`;
}

const shortened = (text: string): string => text.length > MAX_OLD_CHARS
    ? `${text.slice(0, MAX_OLD_CHARS)}\n[cut]`
    : text;

export class Findings {
    private readonly entries: Finding[] = [];
    private readonly knownUrls: Set<string>;

    constructor(prompt: string) {
        this.knownUrls = new Set(addressesIn(prompt));
    }

    get isEmpty(): boolean {
        return !this.entries.length;
    }

    knows(url: string): boolean {
        return this.knownUrls.has(url);
    }

    addHits(turn: number, query: string, hits: Hit[]): void {
        hits.forEach(({ url }) => this.knownUrls.add(url));
        const lines = hits.map(lineOf).join('\n');
        this.addSearch(turn, query, sealed(lines) || 'Nothing found.');
    }

    addFailedSearch(turn: number, query: string): void {
        this.addSearch(turn, query, 'Failed.');
    }

    addPage(turn: number, url: string, page: Page | null): void {
        page?.links.forEach(link => this.knownUrls.add(link.url));
        const text = page ? sealed(textOf(page)) : 'Could not be read.';
        this.entries.push({
            turn, text: `<page url="${sealed(url)}">\n${text}\n</page>`
        });
    }

    textAt(turn: number): string {
        return this.entries.map(one =>
            turn - one.turn > 1 ? shortened(one.text) : one.text).join('\n\n');
    }

    private addSearch(turn: number, query: string, text: string): void {
        this.entries.push({
            turn, text: `<search query="${sealed(query)}">\n${text}\n</search>`
        });
    }
}
