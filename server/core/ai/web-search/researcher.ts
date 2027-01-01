import { z } from 'zod';
import { HttpError } from '#core/errors.js';
import { fill } from '#core/prompts/index.js';
import { logStep } from '#core/log.js';
import { errorText } from '#core/util.js';
import { isPublic, readLinks } from '#core/crawler/page.js';
import type { Question } from '../types.js';
import { Findings } from './findings.js';
import type { WebSearch } from './base-search-api.js';

const MAX_TURNS = 10;
const MAX_SEARCHES = 30;
const MAX_PAGES = 20;
const SEARCHES_AT_ONCE = 6;
const PAGES_AT_ONCE = 4;

interface Answering {
    answer<T>(question: Question<T>): Promise<T>;
}

interface Step<T> {
    queries: string[];
    urls: string[];
    answer: T | null;
}

const uniqueUpTo = (items: string[], limit: number): string[] =>
    [...new Set(items)].slice(0, limit);

export class Researcher<T> {
    private readonly findings: Findings;
    private searchesLeft = MAX_SEARCHES;
    private pagesLeft = MAX_PAGES;

    constructor(
        private readonly ai: Answering,
        private readonly webSearch: WebSearch,
        private readonly question: Question<T>
    ) {
        this.findings = new Findings(question.prompt);
    }

    async run(): Promise<T> {
        for (let turn = 1; turn < MAX_TURNS && this.searchesLeft; turn++) {
            this.question.signal?.throwIfAborted();
            const { queries, urls, answer } = await this.nextStep(turn);
            const wantsMore = queries.length + urls.length > 0;
            if (!wantsMore && !this.findings.isEmpty) {
                return answer ?? this.conclude();
            }
            await this.searchAndOpen(turn, queries, urls);
        }
        return this.conclude();
    }

    private async nextStep(turn: number): Promise<Step<T>> {
        const { task, prompt, schema } = this.question;
        const { searches, pages, answer } = await this.ai.answer({
            ...this.question,
            task: `${task}, web step ${turn}`,
            schema: z.object({
                searches: z.array(z.string()),
                pages: z.array(z.string()),
                answer: schema.nullable()
            }),
            prompt: fill('web-search/step', {
                prompt,
                searches_at_once: SEARCHES_AT_ONCE,
                pages_at_once: PAGES_AT_ONCE,
                searches_left: this.searchesLeft,
                pages_left: this.pagesLeft,
                found: this.findings.textAt(turn)
                    || '(nothing yet: start with your first searches)'
            })
        });
        return {
            queries: uniqueUpTo(
                searches, Math.min(SEARCHES_AT_ONCE, this.searchesLeft)
            ),
            urls: uniqueUpTo(pages, Math.min(PAGES_AT_ONCE, this.pagesLeft)),
            answer
        };
    }

    private async searchAndOpen(
        turn: number, queries: string[], urls: string[]
    ): Promise<void> {
        this.searchesLeft -= queries.length;
        this.pagesLeft -= urls.length;
        const firstAlone = this.findings.isEmpty ? 1 : 0;
        for (const query of queries.slice(0, firstAlone)) {
            await this.search(turn, query);
        }
        await Promise.all([
            ...queries.slice(firstAlone).map(query => this.search(turn, query)),
            ...urls.map(url => this.open(turn, url))
        ]);
    }

    private async search(turn: number, query: string): Promise<void> {
        const { signal } = this.question;
        logStep('research', `searches: ${query}`);
        try {
            const hits = await this.webSearch.search(query, signal);
            this.findings.addHits(
                turn, query, hits.filter(({ url }) => isPublic(url))
            );
        } catch (err) {
            signal?.throwIfAborted();
            if (this.findings.isEmpty) {
                throw err;
            }
            console.warn(`[research] "${query}": ${errorText(err)}`);
            this.findings.addFailedSearch(turn, query);
        }
    }

    private async open(turn: number, url: string): Promise<void> {
        const mayOpen = this.findings.knows(url) && isPublic(url);
        const page = mayOpen
            ? await readLinks(url, this.question.signal)
            : null;
        this.findings.addPage(turn, url, page);
    }

    private async conclude(): Promise<T> {
        if (this.findings.isEmpty) {
            throw new HttpError(
                'aiFailed', 502, 'The AI did not search the web'
            );
        }
        const { task, prompt } = this.question;
        return this.ai.answer({
            ...this.question,
            task: `${task}, web answer`,
            prompt: fill('web-search/end', {
                prompt, found: this.findings.textAt(MAX_TURNS)
            })
        });
    }
}
