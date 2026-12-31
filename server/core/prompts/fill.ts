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

export function fillText(text: string, values: Values, name = 'text'): string {
    const valueOf = (key: string): string | number | boolean => {
        const value = values[key];
        if (value === undefined) {
            throw new Error(`The prompt ${name} has no value for {{${key}}}`);
        }
        return value;
    };
    const choose = (part: string): string => part.replace(
        SECTION, (_tag, sign: string, key: string, inside: string) =>
            !!valueOf(key) === (sign === '#') ? choose(inside) : ''
    );
    return choose(text)
        .replace(BLANK, (_tag, key: string) => String(valueOf(key)));
}

export function fill(name: string, values: Values = {}): string {
    return fillText(readText(name), values, name);
}
