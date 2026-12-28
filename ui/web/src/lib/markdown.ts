export type Block =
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

export type Inline =
    | { type: 'text'; text: string }
    | { type: 'bold'; text: string }
    | { type: 'code'; text: string }
    | { type: 'link'; text: string; href: string };

const ITEM = /^(\s*)(?:[-*•]|(\d{1,3})[.)])\s+(.*)$/;
const HEADING = /^#{1,6}\s+(.*)$/;
const FENCE = /^(\s*)```[^\s`]*[ \t]*([^`]*)$/;
const FENCE_END = /^\s*```\s*$/;

export function parseBlocks(text: string): Block[] {
    const blocks: Block[] = [];
    let open: { indent: number; list: List }[] = [];
    let paragraph: string[] = [];
    let code: { indent: number; title: string; lines: string[] } | null = null;

    const endParagraph = () => {
        if (paragraph.length) {
            blocks.push({ type: 'paragraph', text: paragraph.join('\n') });
            paragraph = [];
        }
    };

    const endCode = () => {
        const inside = code?.lines.join('\n').trim();
        if (code && inside) {
            blocks.push({ type: 'code', title: code.title, text: inside });
        }
        code = null;
    };

    for (const line of text.replace(/\r/g, '').split('\n')) {
        if (code) {
            if (FENCE_END.test(line)) {
                endCode();
            } else {
                const margin = line.length - line.trimStart().length;
                code.lines.push(line.slice(Math.min(code.indent, margin)));
            }
            continue;
        }
        const fence = FENCE.exec(line);
        if (fence) {
            const [, spaces = '', title = ''] = fence;
            endParagraph();
            open = [];
            code = { indent: spaces.length, title: title.trim(), lines: [] };
            continue;
        }

        const item = ITEM.exec(line);
        if (item) {
            endParagraph();
            const [, spaces = '', number, said = ''] = item;
            const indent = spaces.length;
            const ordered = number !== undefined;
            while ((open.at(-1)?.indent ?? -1) > indent) {
                open.pop();
            }
            let current = open.at(-1);
            if (current?.indent === indent && current.list.ordered !== ordered) {
                open.pop();
                current = open.at(-1);
            }
            if (!current || current.indent < indent) {
                const list: List = {
                    type: 'list', ordered, start: Number(number ?? 1), items: []
                };
                const above = current?.list.items.at(-1);
                if (above) {
                    above.lists.push(list);
                } else {
                    blocks.push(list);
                }
                current = { indent, list };
                open.push(current);
            }
            current.list.items.push({ text: said, lists: [] });
            continue;
        }

        if (!line.trim()) {
            endParagraph();
            continue;
        }
        const last = open.at(-1)?.list.items.at(-1);
        if (last && /^\s/.test(line)) {
            last.text += `\n${line.trim()}`;
            continue;
        }
        open = [];
        const heading = HEADING.exec(line);
        if (heading) {
            endParagraph();
            blocks.push({ type: 'heading', text: heading[1] ?? '' });
        } else {
            paragraph.push(line.trim());
        }
    }
    endCode();
    endParagraph();
    return blocks;
}

const INLINE = new RegExp([
    '`([^`]+)`',
    '\\*\\*(.+?)\\*\\*',
    '\\[((?:[^[\\]]|\\[[^[\\]]*\\])+)\\]\\(((?:[^()\\s]|\\([^()\\s]*\\))+)\\)',
    '(https?://[^\\s<>)\\]*`]*[^\\s<>)\\]*`.,;:!?])'
].join('|'), 'g');

export function parseInline(text: string): Inline[] {
    const parts: Inline[] = [];
    let at = 0;
    for (const match of text.matchAll(INLINE)) {
        const [all, code, bold, label, href = '', address = ''] = match;
        if (match.index > at) {
            parts.push({ type: 'text', text: text.slice(at, match.index) });
        }
        if (code) {
            parts.push({ type: 'code', text: code });
        } else if (bold) {
            parts.push({ type: 'bold', text: bold });
        } else if (label) {
            parts.push({ type: 'link', text: label, href });
        } else {
            parts.push({ type: 'link', text: address, href: address });
        }
        at = match.index + all.length;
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

export function plainText(text: string): string {
    const plain = (line: string): string => parseInline(line).map(part => {
        if (part.type === 'bold') {
            return plain(part.text);
        }
        if (part.type === 'link') {
            const label = part.text.replace(/\*\*/g, '');
            const link = readLink(part.href);
            return link && 'url' in link && label !== part.href
                ? `${label} (${link.url})`
                : label;
        }
        return part.text;
    }).join('');
    return text.split('\n')
        .filter(line => !FENCE.test(line))
        .map(line => plain(line.replace(/^#{1,6}\s+/, '')))
        .join('\n');
}
