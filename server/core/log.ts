import { stripVTControlCharacters } from 'node:util';
import { oneLine } from '#shared/parser/clean.js';

export function logStep(area: string, text: string): void {
    const line = oneLine(stripVTControlCharacters(text));
    console.log(`${new Date().toISOString()} [${area}] ${line}`);
}
