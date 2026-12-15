import readline from 'node:readline/promises';
import { styleText } from 'node:util';

/** One question in the terminal. */
export async function ask(question: string): Promise<string> {
    // Open only while it waits: a command that runs between two
    // questions may need the keyboard too, for a password.
    const terminal = readline.createInterface({
        input: process.stdin, output: process.stdout
    });
    try {
        return (await terminal.question(question)).trim();
    } finally {
        terminal.close();
    }
}

/** A numbered list. Enter picks the first. */
export async function choose<T extends { label: string; hint?: string }>(
    title: string, options: T[]
): Promise<T> {
    console.log('');
    console.log(styleText('bold', title));
    options.forEach(({ label, hint }, at) => {
        console.log(`  ${at + 1}) ${label}`);
        if (hint) {
            console.log(styleText('dim', `     ${hint}`));
        }
    });
    for (;;) {
        const typed = await ask('> [1] ');
        const picked = options[Number(typed || 1) - 1];
        if (picked) {
            return picked;
        }
        console.log(`Type a number from 1 to ${options.length}.`);
    }
}
