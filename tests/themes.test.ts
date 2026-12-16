import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { PALETTES } from '../web/src/lib/themes.js';

const css = fs.readFileSync(
    new URL('../web/src/themes.css', import.meta.url), 'utf8'
);

/** The colors inside the first block that starts with this selector. */
function colorsOf(selector: string): Record<string, string> {
    const start = css.indexOf(`${selector} {`);
    assert.notEqual(start, -1, `${selector} is missing`);
    const block = css.slice(start, css.indexOf('}', start));
    return Object.fromEntries(
        [...block.matchAll(/--([\w-]+): (#[0-9a-f]{6});/g)]
            .map(([, name, color]) => [name, color])
    );
}

function light(color: string): number {
    const [r, g, b] = [1, 3, 5].map(at => {
        const value = parseInt(color.slice(at, at + 2), 16) / 255;
        return value <= 0.04045
            ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The color of a tint such as bg-go/10 over another color. */
function tint(ink: string, on: string): string {
    return '#' + [1, 3, 5].map(at => {
        const [over, under] = [ink, on].map(color =>
            parseInt(color.slice(at, at + 2), 16));
        return Math.round(over * 0.1 + under * 0.9)
            .toString(16).padStart(2, '0');
    }).join('');
}

function contrast(one: string, other: string): number {
    const [low, high] = [light(one), light(other)].sort((a, b) => a - b);
    return (high + 0.05) / (low + 0.05);
}

// 4.5 is what WCAG AA asks of small text.
for (const name of Object.keys(PALETTES)) {
    test(`theme ${name}: every text can be read`, () => {
        const blocks = [
            colorsOf(`[data-theme='${name}']`),
            colorsOf(name === 'pitjob' ? '.dark' : `.dark[data-theme='${name}']`)
        ];
        for (const [at, colors] of blocks.entries()) {
            assert.equal(Object.keys(colors).length, 12);
            const pairs = [
                'text', 'quiet', 'action', 'go', 'maybe', 'no', 'blocker'
            ].flatMap(ink => ['background', 'raised'].map(on => [ink, on]));
            // A tag or a score: its color over a tint of itself.
            for (const ink of ['go', 'maybe', 'blocker', 'action']) {
                const name = `raised with ${ink}`;
                colors[name] = tint(colors[ink], colors.raised);
                pairs.push([ink, name]);
            }
            const low = [
                ...pairs, ['on-action', 'action'],
                ['text', 'hover'], ['quiet', 'hover']
            ]
                .map(([ink, on]) => ({
                    ink, on, ratio: contrast(colors[ink], colors[on])
                }))
                .filter(({ ratio }) => ratio < 4.5)
                .map(({ ink, on, ratio }) =>
                    `${ink} on ${on}: ${ratio.toFixed(2)}`);
            assert.deepEqual(low, [], at ? 'dark' : 'light');
        }
    });
}
