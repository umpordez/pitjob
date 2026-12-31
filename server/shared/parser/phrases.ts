import { oneLine, withoutAccents } from './clean.js';

const ANY_ENDING = '*';

const plain = (text: string): string =>
    withoutAccents(oneLine(text)).replaceAll('’', '\'');

const spaced = (text: string): string => text.replaceAll('-', ' ');

export class PlainText {
    readonly written: string;
    readonly spaced: string;
    readonly lower: string;
    private readonly words: Set<string>;

    constructor(text: string) {
        this.written = plain(text);
        this.spaced = spaced(this.written);
        this.lower = this.spaced.toLowerCase();
        this.words = new Set(this.lower.split(/[^a-z0-9]+/));
    }

    mayHave(word: string): boolean {
        return this.words.has(word);
    }
}

export interface Span {
    start: number;
    end: number;
}

export interface Matcher {
    findIn(text: PlainText): Span[];
    areIn(text: PlainText): boolean;
}

const isLetterOrDigit = (letter = ''): boolean =>
    (letter >= 'a' && letter <= 'z') || (letter >= 'A' && letter <= 'Z')
    || (letter >= '0' && letter <= '9');

const isInsideWord = (text: string, at: number): boolean =>
    isLetterOrDigit(text[at - 1]) && isLetterOrDigit(text[at]);

const hasSuffix = (text: string, at: number): boolean =>
    isLetterOrDigit(text[at - 1])
    && (text[at] === '#' || text.startsWith('++', at));

class Phrase {
    private readonly letters: string;
    private readonly anyEnding: boolean;
    private readonly firstWord: string;

    constructor(phrase: string) {
        this.anyEnding = phrase.endsWith(ANY_ENDING);
        this.letters = spaced(plain(
            this.anyEnding ? phrase.slice(0, -1) : phrase
        ));
        this.firstWord = this.wholeFirstWord();
    }

    isPossibleIn(text: PlainText): boolean {
        return !this.firstWord || text.mayHave(this.firstWord);
    }

    private wholeFirstWord(): string {
        const [word = ''] = this.letters.toLowerCase().split(/[^a-z0-9]/);
        const isOnlyWord = word.length === this.letters.length;
        return this.anyEnding && isOnlyWord ? '' : word;
    }

    next(text: string, from = 0): Span | null {
        let start = text.indexOf(this.letters, from);
        while (start >= 0) {
            const end = start + this.letters.length;
            if (!isInsideWord(text, start) && this.endsAt(text, end)) {
                return { start, end };
            }
            start = text.indexOf(this.letters, start + 1);
        }
        return null;
    }

    private endsAt(text: string, end: number): boolean {
        return this.anyEnding
            || (!isInsideWord(text, end) && !hasSuffix(text, end));
    }
}

interface PhraseOptions {
    asWritten?: string[];
    except?: string[];
}

export class Phrases implements Matcher {
    private readonly phrases: Phrase[];
    private readonly asWritten: Phrase[];
    private readonly except: Phrase[];

    constructor(
        phrases: string[], { asWritten = [], except = [] }: PhraseOptions = {}
    ) {
        this.phrases = phrases.map(one => new Phrase(one.toLowerCase()));
        this.asWritten = asWritten.map(one => new Phrase(one));
        this.except = except.map(one => new Phrase(one.toLowerCase()));
    }

    areIn(text: PlainText): boolean {
        return this.phrases.some(one =>
            one.isPossibleIn(text) && this.next(one, text.lower))
            || this.asWritten.some(one =>
                one.isPossibleIn(text) && one.next(text.spaced));
    }

    findIn(text: PlainText): Span[] {
        const isPossible = (one: Phrase) => one.isPossibleIn(text);
        return [
            ...this.phrases.filter(isPossible)
                .flatMap(one => this.all(one, text.lower)),
            ...this.asWritten.filter(isPossible)
                .flatMap(one => this.all(one, text.spaced))
        ].sort((a, b) => a.start - b.start);
    }

    private all(phrase: Phrase, text: string): Span[] {
        const spans: Span[] = [];
        let span = this.next(phrase, text);
        while (span) {
            spans.push(span);
            span = this.next(phrase, text, span.end);
        }
        return spans;
    }

    private next(phrase: Phrase, text: string, from = 0): Span | null {
        let span = phrase.next(text, from);
        while (span && this.isExcepted(text, span.start)) {
            span = phrase.next(text, span.end);
        }
        return span;
    }

    private isExcepted(text: string, start: number): boolean {
        return this.except.some(one => one.next(text, start)?.start === start);
    }
}

interface NearOptions {
    maxChars: number;
    stopAt?: string;
}

export class Near implements Matcher {
    private readonly first: Phrases;
    private readonly then: Phrases;

    constructor(
        first: string[], then: string[], private readonly options: NearOptions
    ) {
        this.first = new Phrases(first);
        this.then = new Phrases(then);
    }

    areIn(text: PlainText): boolean {
        return this.findIn(text).length > 0;
    }

    findIn(text: PlainText): Span[] {
        const firsts = this.first.findIn(text);
        return !firsts.length ? [] : this.then.findIn(text).flatMap(then => {
            const first = firsts.find(({ end }) =>
                this.isNear(text.lower, end, then.start));
            return first ? [{ start: first.start, end: then.end }] : [];
        });
    }

    private isNear(text: string, end: number, start: number): boolean {
        const { maxChars, stopAt = '' } = this.options;
        return end <= start && start - end <= maxChars
            && ![...text.slice(end, start)].some(one => stopAt.includes(one));
    }
}

export class AnyOf implements Matcher {
    private readonly matchers: Matcher[];

    constructor(...matchers: Matcher[]) {
        this.matchers = matchers;
    }

    areIn(text: PlainText): boolean {
        return this.matchers.some(one => one.areIn(text));
    }

    findIn(text: PlainText): Span[] {
        return this.matchers.flatMap(one => one.findIn(text))
            .sort((a, b) => a.start - b.start);
    }
}

export const everyMix = (...parts: string[][]): string[] => parts.reduce(
    (starts, ends) => starts.flatMap(start =>
        ends.map(end => [start, end].filter(Boolean).join(' '))),
    ['']
);
