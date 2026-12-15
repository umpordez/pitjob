/** What the assistant writes: paragraphs, lists, **bold** and links. */
export type Block =
    | { type: 'paragraph'; text: string }
    | { type: 'heading'; text: string }
    | { type: 'code'; text: string }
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
const FENCE = /^\s*```/;

export function parseBlocks(text: string): Block[] {
    const blocks: Block[] = [];
    // The lists still open, outermost first, with their indentation.
    let open: { indent: number; list: List }[] = [];
    let paragraph: string[] = [];
    let code: string[] | null = null;

    const endParagraph = () => {
        if (paragraph.length) {
            blocks.push({ type: 'paragraph', text: paragraph.join('\n') });
            paragraph = [];
        }
    };

    for (const line of text.replace(/\r/g, '').split('\n')) {
        if (FENCE.test(line)) {
            if (code) {
                blocks.push({ type: 'code', text: code.join('\n') });
                code = null;
            } else {
                endParagraph();
                open = [];
                code = [];
            }
            continue;
        }
        if (code) {
            code.push(line);
            continue;
        }

        const item = ITEM.exec(line);
        if (item) {
            endParagraph();
            const indent = item[1].length;
            const ordered = item[2] !== undefined;
            while (open.length && open[open.length - 1].indent > indent) {
                open.pop();
            }
            let current = open[open.length - 1];
            // "1." after "-" at the same depth is another list.
            if (current?.indent === indent && current.list.ordered !== ordered) {
                open.pop();
                current = open[open.length - 1];
            }
            if (!current || current.indent < indent) {
                const list: List = {
                    type: 'list', ordered, start: Number(item[2] ?? 1), items: []
                };
                if (current) {
                    current.list.items[current.list.items.length - 1].lists.push(list);
                } else {
                    blocks.push(list);
                }
                current = { indent, list };
                open.push(current);
            }
            current.list.items.push({ text: item[3], lists: [] });
            continue;
        }

        if (!line.trim()) {
            // Lists stay open: some put an empty line between items.
            endParagraph();
            continue;
        }
        const current = open[open.length - 1];
        if (current && /^\s/.test(line)) {
            // The rest of an item, on a line of its own.
            current.list.items[current.list.items.length - 1].text += `\n${line.trim()}`;
            continue;
        }
        open = [];
        const heading = HEADING.exec(line);
        if (heading) {
            endParagraph();
            blocks.push({ type: 'heading', text: heading[1] });
        } else {
            paragraph.push(line.trim());
        }
    }
    if (code) {
        blocks.push({ type: 'code', text: code.join('\n') });
    }
    endParagraph();
    return blocks;
}

// `code`, **bold**, [label](address), or an address on its own. A
// label can hold [brackets], as job titles do.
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
        const [all, code, bold, label, href, address] = match;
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

/**
 * Where a link leads: a page of this app, another site, or nowhere,
 * which is every scheme but http and https.
 */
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

/** To paste elsewhere: no marks, and addresses only of other sites. */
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
