import { memo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { parseBlocks, parseInline, readLink, type List } from '@/lib/markdown';

type Follow = () => void;

/**
 * The light Markdown of the assistant as React elements, so nothing in
 * it can become HTML. `onFollow` runs when a link leads inside the app.
 */
export const Markdown = memo(function Markdown({ text, onFollow }: {
    text: string;
    onFollow?: Follow;
}) {
    return (
        <div className="space-y-2.5 break-words">
            {parseBlocks(text).map((block, at) => {
                switch (block.type) {
                    case 'list':
                        return <ListBlock key={at} list={block} onFollow={onFollow} />;
                    case 'heading':
                        return (
                            <h3 key={at} className="pt-2">
                                {inline(block.text, onFollow)}
                            </h3>
                        );
                    case 'code':
                        return (
                            <pre
                                key={at}
                                className="whitespace-pre-wrap rounded-md bg-accent p-3 font-sans"
                            >
                                {block.text}
                            </pre>
                        );
                    default:
                        return (
                            <p key={at} className="whitespace-pre-line">
                                {inline(block.text, onFollow)}
                            </p>
                        );
                }
            })}
        </div>
    );
});

function ListBlock({ list, onFollow }: { list: List; onFollow?: Follow }) {
    const items = list.items.map((item, at) => (
        <li key={at}>
            <span className="whitespace-pre-line">{inline(item.text, onFollow)}</span>
            {item.lists.map((nested, index) => (
                <div key={index} className="pt-1">
                    <ListBlock list={nested} onFollow={onFollow} />
                </div>
            ))}
        </li>
    ));
    const look = 'space-y-1.5 pl-5 marker:text-muted-foreground';
    return list.ordered
        ? <ol start={list.start} className={`list-decimal ${look}`}>{items}</ol>
        : <ul className={`list-disc ${look}`}>{items}</ul>;
}

function inline(text: string, onFollow?: Follow): ReactNode[] {
    return parseInline(text).map((part, at) => {
        switch (part.type) {
            case 'bold':
                return <strong key={at}>{inline(part.text, onFollow)}</strong>;
            case 'code':
                return <code key={at} className="rounded-sm bg-accent px-1">{part.text}</code>;
            case 'link': {
                const label = part.text.replace(/\*\*/g, '');
                const link = readLink(part.href);
                if (!link) {
                    return label;
                }
                const look = 'text-primary underline-offset-2 hover:underline';
                return 'to' in link
                    ? (
                        <Link key={at} to={link.to} onClick={onFollow} className={look}>
                            {label}
                        </Link>
                    )
                    : (
                        <a
                            key={at}
                            href={link.url}
                            target="_blank"
                            rel="noreferrer"
                            className={look}
                        >
                            {label}
                        </a>
                    );
            }
            default:
                return part.text;
        }
    });
}
