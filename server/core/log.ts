import { stripVTControlCharacters } from 'node:util';

export function logStep(area: string, text: string): void {
    const line = stripVTControlCharacters(text).replace(/\s+/g, ' ');
    console.log(`${new Date().toISOString()} [${area}] ${line}`);
}
