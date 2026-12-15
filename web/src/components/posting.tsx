import type { ReactNode } from 'react';

const BULLET = /^\s*(?:[-*•·▪◦–]|\d{1,2}[.)])\s+/;
const MAX_HEADING = 60;

/** A short line with no period, alone or ending in a colon. */
function isHeading(line: string, next: string | undefined): boolean {
    const text = line.trim();
    if (!text || text.length > MAX_HEADING || BULLET.test(text)) {
        return false;
    }
    return text.endsWith(':')
        || (!/[.,;!?]$/.test(text) && text.split(/\s+/).length <= 7 && !!next?.trim());
}

/**
 * A posting comes as plain text. This finds its paragraphs, lists and
 * section titles so it can be set to be read, and makes nothing up.
 */
export function Posting({ text }: { text: string }) {
    const lines = text.replace(/\r/g, '').split('\n');
    const blocks: ReactNode[] = [];
    let items: string[] = [];
    let paragraph: string[] = [];

    const flush = () => {
        if (items.length) {
            blocks.push(
                <ul key={blocks.length}>
                    {items.map((item, at) => <li key={at}>{item}</li>)}
                </ul>
            );
            items = [];
        }
        if (paragraph.length) {
            blocks.push(<p key={blocks.length}>{paragraph.join(' ')}</p>);
            paragraph = [];
        }
    };

    lines.forEach((line, at) => {
        const trimmed = line.trim();
        if (!trimmed) {
            flush();
        } else if (BULLET.test(line)) {
            if (paragraph.length) {
                flush();
            }
            items.push(trimmed.replace(BULLET, ''));
        } else if (isHeading(line, lines[at + 1])) {
            flush();
            blocks.push(<h4 key={blocks.length}>{trimmed.replace(/:$/, '')}</h4>);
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
