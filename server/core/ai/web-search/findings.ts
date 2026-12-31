import { sealed } from '#core/prompts/index.js';
import type { readLinks } from '#core/web/page.js';
import type { Hit } from './base-search-api.js';

type Page = Awaited<ReturnType<typeof readLinks>>;

interface Finding {
    turn: number;
    text: string;
}

const OLD_TEXT = 1200;

const addressesIn = (text: string): string[] =>
    (text.match(/https?:\/\/[^\s"'<>)\]]+/g) ?? [])
        .map(url => url.replace(/[.,;:]+$/, ''));

const lineOf = ({ title, url, text, date }: Hit): string =>
    `- ${title}${date && ` (${date})`}\n  ${url}\n  ${text}`;

const shortened = (text: string): string => text.length > OLD_TEXT
    ? `${text.slice(0, OLD_TEXT)}\n[cut]`
    : text;

export class Findings {
    private readonly all: Finding[] = [];
    private readonly known: Set<string>;

    constructor(prompt: string) {
        this.known = new Set(addressesIn(prompt));
    }

    get isEmpty(): boolean {
        return !this.all.length;
    }

    knows(url: string): boolean {
        return this.known.has(url);
    }

    addHits(turn: number, query: string, hits: Hit[]): void {
        hits.forEach(({ url }) => this.known.add(url));
        const lines = hits.map(lineOf).join('\n');
        this.addSearch(turn, query, sealed(lines) || 'Nothing found.');
    }

    addFailedSearch(turn: number, query: string): void {
        this.addSearch(turn, query, 'Failed.');
    }

    addPage(turn: number, url: string, page: Page): void {
        page?.links.forEach(link => this.known.add(link.url));
        const links = page?.links.map(link => `- ${link.text}: ${link.url}`);
        const text = page && links
            ? sealed(`${page.text}\n\nLinks on it:\n${links.join('\n')}`)
            : 'Could not be read.';
        this.all.push({
            turn, text: `<page url="${sealed(url)}">\n${text}\n</page>`
        });
    }

    textAt(turn: number): string {
        return this.all.map(one =>
            turn - one.turn > 1 ? shortened(one.text) : one.text).join('\n\n');
    }

    private addSearch(turn: number, query: string, text: string): void {
        this.all.push({
            turn, text: `<search query="${sealed(query)}">\n${text}\n</search>`
        });
    }
}
