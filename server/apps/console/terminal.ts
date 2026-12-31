import { on } from 'node:events';
import readline from 'node:readline';
import { Writable } from 'node:stream';
import { styleText } from 'node:util';
import { first } from '#core/util.js';

type Format = Parameters<typeof styleText>[0];

const { env } = process;
const isDumb = env.TERM === 'dumb';

export const canAsk = (): boolean =>
    !!process.stdin.isTTY && !!process.stdout.isTTY && !env.CI;

export const canDraw = (): boolean => canAsk() && !isDumb;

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

export function paint(
    format: Format, text: string, stream: { isTTY?: boolean } = process.stdout
): string {
    return hasColor(stream)
        ? styleText(format, text, { validateStream: false })
        : text;
}

export const bold = (text: string): string => paint('bold', text);
export const dim = (text: string): string => paint('dim', text);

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

function fit(text: string, used = 0): string {
    const room = (process.stdout.columns || 80) - used - 1;
    return text.length > room ? `${text.slice(0, room - 1)}…` : text;
}

export function count(n: number, one: string, many = `${one}s`): string {
    return `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
}

export function took(ms: number): string {
    const seconds = Math.round(ms / 1000);
    const [h, m, s] = [
        Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60
    ];
    if (h) {
        return `${h}h ${m}m`;
    }
    return m ? `${m}m ${s}s` : `${s}s`;
}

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

function distance(a: string, b: string): number {
    let row = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) {
        const next = [i];
        for (let j = 1; j <= b.length; j++) {
            next[j] = Math.min(
                (row[j] ?? 0) + 1, (next[j - 1] ?? 0) + 1,
                (row[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1)
            );
        }
        row = next;
    }
    return row[b.length] ?? 0;
}

export function closest(typed: string, known: string[]): string | undefined {
    const [best] = known
        .map(name => ({ name, far: distance(typed.toLowerCase(), name) }))
        .filter(({ name, far }) => far <= Math.max(1, name.length / 3))
        .sort((a, b) => a.far - b.far);
    return best?.name;
}

export const INTERRUPTED = 130;

function exitInterrupted(): never {
    process.stdout.write('\n');
    process.exit(INTERRUPTED);
}

function question(text: string, isSecret: boolean): Promise<string> {
    let isMuted = false;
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
        terminal.on('SIGINT', exitInterrupted);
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

export function ask(text: string): Promise<string> {
    return question(text, false);
}

export function askSecret(text: string): Promise<string> {
    return question(text, true);
}

export async function confirm(text: string): Promise<boolean> {
    return !/^n/i.test(await ask(`${text} ${dim('[Y/n]')} `));
}

interface Option {
    label: string;
    hint?: string;
}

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

class Menu<T extends Option> {
    private at = 0;

    constructor(private readonly options: T[]) {}

    async pick(): Promise<T> {
        const { stdin, stdout } = process;
        readline.emitKeypressEvents(stdin);
        stdin.setRawMode(true);
        stdin.resume();
        this.draw();
        try {
            await this.untilEnter();
        } finally {
            stdin.setRawMode(false);
            stdin.pause();
        }
        this.goToTop();
        readline.clearScreenDown(stdout);
        return first(this.options.slice(this.at), 'option');
    }

    private async untilEnter(): Promise<void> {
        for await (const [typed, key] of on(process.stdin, 'keypress')) {
            if (key.ctrl && key.name === 'c') {
                process.stdin.setRawMode(false);
                exitInterrupted();
            }
            if (key.name === 'return') {
                return;
            }
            this.move(typed, key.name);
            this.goToTop();
            this.draw();
        }
    }

    private move(typed: string | undefined, name: string | undefined): void {
        const { length } = this.options;
        const number = Number(typed);
        if (name === 'up' || name === 'k') {
            this.at = (this.at + length - 1) % length;
        } else if (name === 'down' || name === 'j') {
            this.at = (this.at + 1) % length;
        } else if (number >= 1 && number <= length) {
            this.at = number - 1;
        }
    }

    private lines(): string[] {
        return [
            ...this.options.flatMap(({ label, hint }, index) => [
                index === this.at
                    ? paint('cyan', fit(`${POINTER} ${label}`, 2))
                    : fit(`  ${label}`, 2),
                ...hint ? [dim(fit(`    ${hint}`, 2))] : []
            ]),
            dim(fit('Up and down or a number, then Enter', 2))
        ];
    }

    private goToTop(): void {
        readline.moveCursor(process.stdout, 0, -this.lines().length);
    }

    private draw(): void {
        process.stdout.write(
            this.lines().map(line => `\x1b[2K  ${line}\n`).join('')
        );
    }
}

export async function choose<T extends Option>(
    title: string, options: T[]
): Promise<T> {
    console.log('');
    console.log(bold(title));
    if (!canDraw()) {
        return chooseByNumber(options);
    }
    const picked = await new Menu(options).pick();
    console.log(`  ${mark('ok')} ${picked.label}`);
    return picked;
}

interface Spinner {
    say(text: string): void;
    keep(line: string): void;
    stop(): void;
}

class DrawnSpinner implements Spinner {
    private frame = 0;
    private readonly timer = setInterval(() => this.draw(), 80);

    constructor(private text: string) {
        this.draw();
    }

    say(text: string): void {
        this.text = text;
    }

    keep(line: string): void {
        this.clear();
        console.log(line);
        this.draw();
    }

    stop(): void {
        clearInterval(this.timer);
        this.clear();
    }

    private clear(): void {
        process.stdout.write('\r\x1b[2K');
    }

    private draw(): void {
        this.frame = (this.frame + 1) % FRAMES.length;
        this.clear();
        process.stdout.write(`  ${paint('cyan', FRAMES[this.frame] ?? '')} `
            + fit(this.text, 4));
    }
}

const SILENT: Spinner = {
    say() {}, keep: line => console.log(line), stop() {}
};

export const spin = (text = ''): Spinner =>
    canDraw() ? new DrawnSpinner(text) : SILENT;
