type Block =
    | { type: 'paragraph'; text: string }
    | { type: 'heading'; text: string }
    | { type: 'code'; title: string; text: string }
    | List;

export interface List {
    type: 'list';
    ordered: boolean;
    start: number;
    items: { text: string; lists: List[] }[];
}

type Inline =
    | { type: 'text'; text: string }
    | { type: 'bold'; text: string }
    | { type: 'code'; text: string }
    | { type: 'link'; text: string; href: string };

const ITEM = /^(\s*)(?:[-*•]|(\d{1,3})[.)])\s+(.*)$/;
const HEADING = /^#{1,6}\s+(.*)$/;
const FENCE = /^(\s*)```[^\s`]*[ \t]*([^`]*)$/;
const FENCE_END = /^\s*```\s*$/;

class BlockParser {
    private readonly blocks: Block[] = [];
    private openLists: { indent: number; list: List }[] = [];
    private paragraph: string[] = [];
    private code: { indent: number; title: string; lines: string[] } | null = null;

    parse(text: string): Block[] {
        for (const line of text.replace(/\r/g, '').split('\n')) {
            this.readLine(line);
        }
        this.endCode();
        this.endParagraph();
        return this.blocks;
    }

    private readLine(line: string): void {
        if (this.code) {
            this.readCodeLine(line, this.code);
            return;
        }
        const fence = FENCE.exec(line);
        if (fence) {
            this.startCode(fence);
            return;
        }
        const item = ITEM.exec(line);
        if (item) {
            this.addItem(item);
            return;
        }
        if (!line.trim()) {
            this.endParagraph();
            return;
        }
        const lastItem = this.openLists.at(-1)?.list.items.at(-1);
        if (lastItem && /^\s/.test(line)) {
            lastItem.text += `\n${line.trim()}`;
            return;
        }
        this.openLists = [];
        const heading = HEADING.exec(line);
        if (heading) {
            this.endParagraph();
            this.blocks.push({ type: 'heading', text: heading[1] ?? '' });
            return;
        }
        this.paragraph.push(line.trim());
    }

    private startCode([, spaces = '', title = '']: RegExpExecArray): void {
        this.endParagraph();
        this.openLists = [];
        this.code = { indent: spaces.length, title: title.trim(), lines: [] };
    }

    private readCodeLine(
        line: string, { indent, lines }: { indent: number; lines: string[] }
    ): void {
        if (FENCE_END.test(line)) {
            this.endCode();
            return;
        }
        const margin = line.length - line.trimStart().length;
        lines.push(line.slice(Math.min(indent, margin)));
    }

    private endCode(): void {
        const text = this.code?.lines.join('\n').trim();
        if (this.code && text) {
            this.blocks.push({ type: 'code', title: this.code.title, text });
        }
        this.code = null;
    }

    private addItem([, spaces = '', number, text = '']: RegExpExecArray): void {
        this.endParagraph();
        const indent = spaces.length;
        const ordered = number !== undefined;
        const item = { text, lists: [] };
        this.openLists = this.openLists.filter(open => open.indent < indent
            || (open.indent === indent && open.list.ordered === ordered));

        const current = this.openLists.at(-1);
        if (current?.indent === indent) {
            current.list.items.push(item);
            return;
        }
        const list: List = {
            type: 'list', ordered, start: Number(number ?? 1), items: [item]
        };
        const siblings = current?.list.items.at(-1)?.lists ?? this.blocks;
        siblings.push(list);
        this.openLists.push({ indent, list });
    }

    private endParagraph(): void {
        if (this.paragraph.length) {
            this.blocks.push({ type: 'paragraph', text: this.paragraph.join('\n') });
            this.paragraph = [];
        }
    }
}

export function parseBlocks(text: string): Block[] {
    return new BlockParser().parse(text);
}

const INLINE = new RegExp([
    '`([^`]+)`',
    '\\*\\*(.+?)\\*\\*',
    '\\[((?:[^[\\]]|\\[[^[\\]]*\\])+)\\]\\(((?:[^()\\s]|\\([^()\\s]*\\))+)\\)',
    '(https?://[^\\s<>)\\]*`]*[^\\s<>)\\]*`.,;:!?])'
].join('|'), 'g');

function inlineOf(match: RegExpExecArray): Inline {
    const [, code, bold, label, href = '', address = ''] = match;
    if (code) {
        return { type: 'code', text: code };
    }
    if (bold) {
        return { type: 'bold', text: bold };
    }
    return label
        ? { type: 'link', text: label, href }
        : { type: 'link', text: address, href: address };
}

export function parseInline(text: string): Inline[] {
    const parts: Inline[] = [];
    let at = 0;
    for (const match of text.matchAll(INLINE)) {
        if (match.index > at) {
            parts.push({ type: 'text', text: text.slice(at, match.index) });
        }
        parts.push(inlineOf(match));
        at = match.index + match[0].length;
    }
    if (at < text.length) {
        parts.push({ type: 'text', text: text.slice(at) });
    }
    return parts;
}

export function readLink(href: string): { to: string } | { url: string } | null {
    let url: URL;
    try {
        url = new URL(href, window.location.origin);
    } catch {
        return null;
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        return null;
    }
    return url.origin === window.location.origin
        ? { to: url.pathname + url.search + url.hash }
        : { url: url.href };
}

function plainPart(part: Inline): string {
    if (part.type === 'bold') {
        return plainLine(part.text);
    }
    if (part.type !== 'link') {
        return part.text;
    }
    const label = part.text.replace(/\*\*/g, '');
    const link = readLink(part.href);
    return link && 'url' in link && label !== part.href
        ? `${label} (${link.url})`
        : label;
}

function plainLine(line: string): string {
    return parseInline(line).map(plainPart).join('');
}

export function plainText(text: string): string {
    return text.split('\n')
        .filter(line => !FENCE.test(line))
        .map(line => plainLine(line.replace(/^#{1,6}\s+/, '')))
        .join('\n');
}
