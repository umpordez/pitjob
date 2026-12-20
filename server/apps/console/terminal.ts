import readline from 'node:readline';
import { Writable } from 'node:stream';
import { styleText } from 'node:util';

// What every command says and asks goes through here, so that it reads
// the same in a terminal, in a pipe, in CI and on an old Windows.

type Format = Parameters<typeof styleText>[0];

const { env } = process;
const isDumb = env.TERM === 'dumb';

/** A person is there to answer. */
export const canAsk = (): boolean =>
    !!process.stdin.isTTY && !!process.stdout.isTTY && !env.CI;

/** Lines can be drawn again: a spinner, a list to move in. */
export const canDraw = (): boolean => canAsk() && !isDumb;

/** https://no-color.org, and what `chalk` and Node itself look at. */
export function hasColor(
    stream: { isTTY?: boolean } = process.stdout,
    vars: NodeJS.ProcessEnv = env
): boolean {
    if (vars.FORCE_COLOR) {
        return vars.FORCE_COLOR !== '0';
    }
    return !vars.NO_COLOR && !vars.NODE_DISABLE_COLORS
        && vars.TERM !== 'dumb' && !!stream.isTTY;
}

/** Color, when whoever reads the stream can see it. */
export function paint(
    format: Format, text: string, stream: { isTTY?: boolean } = process.stdout
): string {
    // Node 22.12 colors always and newer ones look at the stream on
    // their own: here it is decided once, the same for all of them.
    return hasColor(stream)
        ? styleText(format, text, { validateStream: false })
        : text;
}

export const bold = (text: string): string => paint('bold', text);
export const dim = (text: string): string => paint('dim', text);

// The console of Windows before Windows Terminal, and the one of Linux
// with no desktop, have no such letters.
const hasUnicode = process.platform === 'win32'
    ? !!env.WT_SESSION || env.TERM_PROGRAM === 'vscode'
    : env.TERM !== 'linux' && !isDumb;

export type State = 'ok' | 'warn' | 'fail' | 'off';

const MARKS: Record<State, [string, string, Format]> = {
    ok: ['✔', '+', 'green'],
    warn: ['!', '!', 'yellow'],
    fail: ['✖', 'x', 'red'],
    off: ['○', '-', 'dim']
};
const POINTER = hasUnicode ? '❯' : '>';
const FRAMES = hasUnicode ? '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏' : '-\\|/';

export function mark(state: State): string {
    const [unicode, ascii, color] = MARKS[state];
    return paint(color, hasUnicode ? unicode : ascii);
}

/** Cut to what fits in one line of the terminal. */
function fit(text: string, used = 0): string {
    const room = (process.stdout.columns || 80) - used - 1;
    return text.length > room ? `${text.slice(0, room - 1)}…` : text;
}

/** "1 job", "2 jobs". */
export function count(n: number, one: string, many = `${one}s`): string {
    return `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
}

/** "4m 12s" */
export function took(ms: number): string {
    const seconds = Math.round(ms / 1000);
    const [h, m, s] = [
        Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60
    ];
    return h ? `${h}h ${m}m` : m ? `${m}m ${s}s` : `${s}s`;
}

/** "3 hours ago" */
export function ago(date: string | Date, now = Date.now()): string {
    const minutes = Math.floor((now - new Date(date).getTime()) / 60_000);
    if (minutes < 1) {
        return 'just now';
    }
    if (minutes < 60) {
        return `${count(minutes, 'minute')} ago`;
    }
    return minutes < 60 * 24
        ? `${count(Math.floor(minutes / 60), 'hour')} ago`
        : `${count(Math.floor(minutes / 60 / 24), 'day')} ago`;
}

/** The command that was meant, when a typo is close to one. */
export function closest(typed: string, known: string[]): string | undefined {
    const distance = (a: string, b: string): number => {
        let row = [...Array(b.length + 1).keys()];
        for (let i = 1; i <= a.length; i++) {
            const next = [i];
            for (let j = 1; j <= b.length; j++) {
                next[j] = Math.min(
                    row[j] + 1, next[j - 1] + 1,
                    row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
                );
            }
            row = next;
        }
        return row[b.length];
    };
    const [best] = known
        .map(name => ({ name, far: distance(typed.toLowerCase(), name) }))
        .filter(({ name, far }) => far <= Math.max(1, name.length / 3))
        .sort((a, b) => a.far - b.far);
    return best?.name;
}

/** Ctrl+C in the middle of a question. */
function leave(): never {
    process.stdout.write('\n');
    process.exit(130);
}

function question(text: string, isSecret: boolean): Promise<string> {
    let isMuted = false;
    // Open only while it waits: a command that runs between two
    // questions may need the keyboard too, for a password.
    const terminal = readline.createInterface({
        input: process.stdin,
        output: new Writable({
            write(chunk, _encoding, done) {
                if (!isMuted) {
                    process.stdout.write(chunk);
                }
                done();
            }
        }),
        terminal: !!process.stdin.isTTY
    });
    return new Promise(resolve => {
        terminal.on('SIGINT', leave);
        // The input ended, as in a pipe: the same as an empty answer.
        terminal.on('close', () => resolve(''));
        terminal.question(text, answer => {
            if (isMuted) {
                process.stdout.write(
                    `${dim(answer ? '(hidden)' : '(empty)')}\n`
                );
            }
            resolve(answer.trim());
            terminal.close();
        });
        isMuted = isSecret && !!process.stdin.isTTY;
    });
}

/** One question in the terminal. */
export function ask(text: string): Promise<string> {
    return question(text, false);
}

/** The same for a key: what is typed does not show. */
export function askSecret(text: string): Promise<string> {
    return question(text, true);
}

/** Enter is a yes. */
export async function confirm(text: string): Promise<boolean> {
    return !/^n/i.test(await ask(`${text} ${dim('[Y/n]')} `));
}

export interface Option {
    label: string;
    hint?: string;
}

/** Type the number: for a terminal that cannot draw. */
async function chooseByNumber<T extends Option>(options: T[]): Promise<T> {
    options.forEach(({ label, hint }, at) => {
        console.log(`  ${at + 1}) ${label}`);
        if (hint) {
            console.log(dim(`     ${hint}`));
        }
    });
    if (!process.stdin.isTTY) {
        throw new Error('This needs an answer: run it in a terminal.');
    }
    for (;;) {
        const picked = options[Number(await ask('> [1] ') || 1) - 1];
        if (picked) {
            return picked;
        }
        console.log(`Type a number from 1 to ${options.length}.`);
    }
}

/** A list to pick from: arrows or a number, then Enter. */
export async function choose<T extends Option>(
    title: string, options: T[]
): Promise<T> {
    console.log('');
    console.log(bold(title));
    if (!canDraw()) {
        return chooseByNumber(options);
    }

    const { stdin, stdout } = process;
    let at = 0;
    const lines = (): string[] => [
        ...options.flatMap(({ label, hint }, index) => [
            index === at
                ? paint('cyan', fit(`${POINTER} ${label}`, 2))
                : fit(`  ${label}`, 2),
            ...hint ? [dim(fit(`    ${hint}`, 2))] : []
        ]),
        dim(fit('Up and down or a number, then Enter', 2))
    ];
    const draw = (isFirst = false): void => {
        const all = lines();
        if (!isFirst) {
            readline.moveCursor(stdout, 0, -all.length);
        }
        stdout.write(all.map(line => `\x1b[2K  ${line}\n`).join(''));
    };

    readline.emitKeypressEvents(stdin);
    stdin.setRawMode(true);
    stdin.resume();
    draw(true);
    try {
        await new Promise<void>(resolve => {
            const onKey = (typed: string | undefined, key: readline.Key) => {
                const number = Number(typed);
                if (key.ctrl && key.name === 'c') {
                    stdin.setRawMode(false);
                    leave();
                }
                if (key.name === 'return') {
                    stdin.off('keypress', onKey);
                    return resolve();
                }
                if (key.name === 'up' || key.name === 'k') {
                    at = (at + options.length - 1) % options.length;
                } else if (key.name === 'down' || key.name === 'j') {
                    at = (at + 1) % options.length;
                } else if (number >= 1 && number <= options.length) {
                    at = number - 1;
                }
                draw();
            };
            stdin.on('keypress', onKey);
        });
    } finally {
        stdin.setRawMode(false);
        stdin.pause();
    }
    // Only the answer stays on the screen.
    readline.moveCursor(stdout, 0, -lines().length);
    readline.clearScreenDown(stdout);
    console.log(`  ${mark('ok')} ${options[at].label}`);
    return options[at];
}

export interface Spinner {
    /** What it is doing now. */
    say(text: string): void;
    /** A line that stays, above it. */
    keep(line: string): void;
    stop(): void;
}

/**
 * Something that turns while the work goes on. Where lines cannot be
 * drawn again, only what stays is written.
 */
export function spin(text = ''): Spinner {
    if (!canDraw()) {
        return { say() {}, keep: line => console.log(line), stop() {} };
    }
    let frame = 0;
    let now = text;
    const clear = (): boolean => process.stdout.write('\r\x1b[2K');
    const draw = (): void => {
        frame = (frame + 1) % FRAMES.length;
        clear();
        process.stdout.write(
            `  ${paint('cyan', FRAMES[frame])} ${fit(now, 4)}`
        );
    };
    const timer = setInterval(draw, 80);
    draw();
    return {
        say(next) {
            now = next;
        },
        keep(line) {
            clear();
            console.log(line);
            draw();
        },
        stop() {
            clearInterval(timer);
            clear();
        }
    };
}
