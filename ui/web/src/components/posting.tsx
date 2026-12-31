import type { ReactNode } from 'react';

const BULLET = /^\s*(?:[-*•·▪◦\u2013]|\d{1,2}[.)])\s+/;
const MAX_HEADING_CHARS = 60;
const LINK = /(https?:\/\/[^\s<>()]+[^\s<>().,;:!?])/;

function isShort(line: string): boolean {
    const text = line.trim();
    return !!text && text.length <= MAX_HEADING_CHARS && !BULLET.test(text)
        && !LINK.test(text) && !/[.,;!?]$/.test(text)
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
    return unmark(text).split(LINK).map((part, at) => at % 2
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

const headingText = (text: string) => unmark(text).replace(/:$/, '');

function titleIn(line: string, next: string | undefined): string | null {
    const marked = MARKED_TITLE.exec(line);
    if (marked) {
        return marked[1] ?? marked[2] ?? '';
    }
    return isHeading(line, next) ? line.trim() : null;
}

class PostingBlocks {
    private readonly blocks: ReactNode[] = [];
    private items: string[] = [];
    private paragraph: string[] = [];

    build(text: string): ReactNode[] {
        const lines = text.replace(/\r/g, '').split('\n');
        lines.forEach((line, at) =>
            this.addLine(line, lines.slice(at + 1).find(other => other.trim())));
        this.closeBlock();
        return this.blocks;
    }

    private addLine(line: string, next: string | undefined): void {
        if (!line.trim()) {
            this.addBlank(next);
            return;
        }
        const title = titleIn(line, next);
        if (title !== null) {
            this.closeBlock();
            this.blocks.push(<h4 key={this.blocks.length}>{headingText(title)}</h4>);
            return;
        }
        if (BULLET.test(line)) {
            this.closeParagraph();
            this.items.push(line.trim().replace(BULLET, ''));
            return;
        }
        this.closeList();
        this.paragraph.push(line.trim());
    }

    private addBlank(next: string | undefined): void {
        const isInsideList = this.items.length > 0 && !!next && BULLET.test(next);
        if (!isInsideList) {
            this.closeBlock();
        }
    }

    private closeBlock(): void {
        this.closeList();
        this.closeParagraph();
    }

    private closeList(): void {
        if (!this.items.length) {
            return;
        }
        this.blocks.push(
            <ul key={this.blocks.length}>
                {this.items.map((item, at) => <li key={at}>{linked(item)}</li>)}
            </ul>
        );
        this.items = [];
    }

    private closeParagraph(): void {
        if (!this.paragraph.length) {
            return;
        }
        this.blocks.push(<p key={this.blocks.length}>{linked(this.paragraph.join(' '))}</p>);
        this.paragraph = [];
    }
}

export function Posting({ text }: { text: string }) {
    return (
        <div className="prose-posting break-words">{new PostingBlocks().build(text)}</div>
    );
}
