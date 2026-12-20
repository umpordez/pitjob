import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// A site that fills in with JavaScript has no text until a browser runs
// it. Most computers have one that does it without opening a window.

const MAC = ['Google Chrome', 'Microsoft Edge', 'Brave Browser', 'Chromium']
    .map(name => `/Applications/${name}.app/Contents/MacOS/${name}`);
const LINUX = [
    'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser',
    'microsoft-edge'
].map(name => `/usr/bin/${name}`);
const WINDOWS = ['Google\\Chrome', 'Microsoft\\Edge'].flatMap(name => [
    process.env.ProgramFiles, process.env['ProgramFiles(x86)']
].filter(folder => folder !== undefined).map(folder => path.join(
    folder, name, 'Application',
    name.endsWith('Edge') ? 'msedge.exe' : 'chrome.exe'
)));

const PLACES: Partial<Record<NodeJS.Platform, string[]>> = {
    darwin: MAC, linux: LINUX, win32: WINDOWS
};

/** The page after its scripts ran, as HTML, or '' with no browser. */
export async function renderPage(url: string): Promise<string> {
    const browser = PLACES[process.platform]?.find(place =>
        fs.existsSync(place));
    if (!browser) {
        return '';
    }
    // A profile of its own, empty: none of the person's logins.
    const profile = await fs.promises.mkdtemp(
        path.join(os.tmpdir(), 'pitjob-browser-')
    );
    try {
        return await new Promise<string>(resolve => {
            execFile(browser, [
                '--headless=new', '--disable-gpu', '--no-first-run',
                `--user-data-dir=${profile}`, '--virtual-time-budget=10000',
                '--dump-dom', url
            ], { timeout: 30_000, maxBuffer: 20_000_000 }, (err, html) => {
                if (err) {
                    console.warn(`[browser] ${url}`, err.message);
                }
                resolve(html);
            });
        });
    } finally {
        await fs.promises.rm(profile, {
            recursive: true, force: true, maxRetries: 3, retryDelay: 200
        }).catch(err => console.warn('[browser] clean up failed', err));
    }
}
