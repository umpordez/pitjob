import type { ReactNode } from 'react';

const BULLET = /^\s*(?:[-*•·▪◦\u2013]|\d{1,2}[.)])\s+/;
const MAX_HEADING = 60;
const URL = /(https?:\/\/[^\s<>()]+[^\s<>().,;:!?])/;

function isShort(line: string): boolean {
    const text = line.trim();
    return !!text && text.length <= MAX_HEADING && !BULLET.test(text)
        && !URL.test(text) && !/[.,;!?]$/.test(text)
        && !/:\s+\S/.test(text) && text.split(/\s+/).length <= 8;
}

function isHeading(line: string, next: string | undefined): boolean {
    const text = line.trim();
    return isShort(text) && !!next && (
        /:$/.test(text) || (/[A-Z]{3}/.test(text) && text === text.toUpperCase())
        || (/^[\p{Lu}\p{Extended_Pictographic}]/u.test(text) && !isShort(next))
    );
}

const MARKED_TITLE = /^\s*(?:#{1,6}\s+(.+?)\s*#*|\*\*([^*]+)\*\*:?)\s*$/;

const unmark = (text: string) => text
    .replace(/\*\*(.+?)\*\*/g, '$1').replace(/\\([-*_.#+&])/g, '$1');

function linked(text: string): ReactNode {
    return unmark(text).split(URL).map((part, at) => at % 2
        ? (
            <a
                key={at}
                href={part}
                target="_blank"
                rel="noreferrer"
                className="break-all text-primary hover:underline"
            >
                {part.replace(/^https?:\/\/(www\.)?/, '')}
            </a>
        )
        : part);
}

export function Posting({ text }: { text: string }) {
    const lines = text.replace(/\r/g, '').split('\n');
    const blocks: ReactNode[] = [];
    let items: string[] = [];
    let paragraph: string[] = [];

    const flush = () => {
        if (items.length) {
            blocks.push(
                <ul key={blocks.length}>
                    {items.map((item, at) => <li key={at}>{linked(item)}</li>)}
                </ul>
            );
            items = [];
        }
        if (paragraph.length) {
            blocks.push(<p key={blocks.length}>{linked(paragraph.join(' '))}</p>);
            paragraph = [];
        }
    };

    lines.forEach((line, at) => {
        const trimmed = line.trim();
        const next = lines.slice(at + 1).find(other => other.trim());
        if (!trimmed) {
            if (!items.length || !next || !BULLET.test(next)) {
                flush();
            }
        } else if (MARKED_TITLE.test(line)) {
            const [, hash, bold = ''] = MARKED_TITLE.exec(line) ?? [];
            flush();
            blocks.push(<h4 key={blocks.length}>{unmark(hash ?? bold).replace(/:$/, '')}</h4>);
        } else if (BULLET.test(line)) {
            if (paragraph.length) {
                flush();
            }
            items.push(trimmed.replace(BULLET, ''));
        } else if (isHeading(line, next)) {
            flush();
            blocks.push(<h4 key={blocks.length}>{unmark(trimmed).replace(/:$/, '')}</h4>);
        } else {
            if (items.length) {
                flush();
            }
            paragraph.push(trimmed);
        }
    });
    flush();

    return <div className="prose-posting break-words">{blocks}</div>;
}
