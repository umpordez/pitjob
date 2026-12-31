import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../system/root.js';

export type Values = Record<string, string | number | boolean>;

const TEXTS = path.join(ROOT, 'core/prompts/texts');
const TAG_LINE = /^(\{\{[#^/]\w+\}\})(?:\n|$)/gm;
const PART = /\{\{([\w-]+\/[\w-]+)\}\}/g;
const SECTION = /\{\{([#^])(\w+)\}\}([\s\S]*?)\{\{\/\2\}\}/g;
const BLANK = /\{\{(\w+)\}\}/g;

function readText(name: string): string {
    return fs.readFileSync(path.join(TEXTS, `${name}.txt`), 'utf8')
        .replace(/\r\n/g, '\n')
        .replace(/\n$/, '')
        .replace(TAG_LINE, '$1')
        .replace(PART, (_tag, part: string) => readText(part));
}

class Blanks {
    constructor(
        private readonly values: Values, private readonly name: string
    ) {}

    fill(text: string): string {
        return this.chooseSections(text)
            .replace(BLANK, (_tag, key: string) => String(this.read(key)));
    }

    private chooseSections(text: string): string {
        return text.replace(
            SECTION, (_tag, sign: string, key: string, inside: string) =>
                !!this.read(key) === (sign === '#')
                    ? this.chooseSections(inside)
                    : ''
        );
    }

    private read(key: string): string | number | boolean {
        const value = this.values[key];
        if (value === undefined) {
            throw new Error(
                `The prompt ${this.name} has no value for {{${key}}}`
            );
        }
        return value;
    }
}

export const fillText = (
    text: string, values: Values, name = 'text'
): string => new Blanks(values, name).fill(text);

export function fill(name: string, values: Values = {}): string {
    return fillText(readText(name), values, name);
}
