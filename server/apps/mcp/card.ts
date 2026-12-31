import type { Locale } from '#shared/locales.js';

export const CARD = 'ui://pitjob/file.html';
export const CARD_TYPE = 'text/html;profile=mcp-app';
export const FILE_KEY = 'pitjob/file';
export const WORKING_KEY = 'pitjob/working';

type TextKey = 'making' | 'download' | 'copy' | 'saved' | 'blocked' | 'copied'
    | 'byHand' | 'failed' | 'lost';

const TEXTS: Record<Locale, Record<TextKey, string>> = {
    en: {
        making: 'Making the practice...',
        download: 'Download',
        copy: 'Copy',
        saved: 'Download started',
        blocked: 'If no download started, this app blocks it: use Copy and '
            + 'paste it in SayK, in Import practice',
        copied: 'Copied. In SayK, paste it in Import practice',
        byHand: 'Select and copy the text below',
        failed: 'The practice was not made',
        lost: 'The file did not get here. Ask for the practice again'
    },
    'pt-BR': {
        making: 'Montando o treino...',
        download: 'Baixar',
        copy: 'Copiar',
        saved: 'Download iniciado',
        blocked: 'Se nada baixou, este app bloqueia downloads: use Copiar e '
            + 'cole no SayK, em Importar treino',
        copied: 'Copiado. No SayK, cole em Importar treino',
        byHand: 'Selecione e copie o texto abaixo',
        failed: 'O treino não foi feito',
        lost: 'O arquivo não chegou aqui. Peça o treino de novo'
    },
    es: {
        making: 'Armando la práctica...',
        download: 'Descargar',
        copy: 'Copiar',
        saved: 'Descarga iniciada',
        blocked: 'Si no se descargó nada, esta app lo bloquea: usa Copiar y '
            + 'pégalo en SayK, en Importar práctica',
        copied: 'Copiado. En SayK, pégalo en Importar práctica',
        byHand: 'Selecciona y copia el texto de abajo',
        failed: 'La práctica no se hizo',
        lost: 'El archivo no llegó aquí. Pide la práctica otra vez'
    }
};

const STYLE = `
:root { color-scheme: light dark; font: 15px/1.45 system-ui, sans-serif }
body { margin: 0; padding: 14px 16px }
#name { font-weight: 600; overflow-wrap: anywhere }
#buttons { display: flex; gap: 8px; margin-top: 10px }
button { font: inherit; min-height: 40px; padding: 0 18px; cursor: pointer;
    border: 1px solid GrayText; border-radius: 10px;
    background: transparent; color: CanvasText }
#download { background: CanvasText; color: Canvas;
    border-color: CanvasText }
button:disabled { opacity: .5; cursor: default }
#status:not(:empty) { margin-top: 10px }
textarea { width: 100%; height: 120px; margin-top: 10px;
    box-sizing: border-box; font: 12px ui-monospace, monospace }
[hidden] { display: none !important }
`;

const SCRIPT = String.raw`
const find = id => document.getElementById(id);
const waiting = new Map();
let last = 0;
let capabilities = {};
let file;
let isWaiting = false;
let words = TEXTS.en;

const post = message =>
    window.parent.postMessage({ jsonrpc: '2.0', ...message }, '*');

const ask = (method, params) => new Promise((resolve, reject) => {
    const id = ++last;
    waiting.set(id, { resolve, reject });
    post({ id, method, params });
});

const say = key => {
    find('status').textContent = key ? words[key] : '';
};

function setLanguage(locale) {
    const language = String(locale || '').slice(0, 2).toLowerCase();
    const known = Object.keys(TEXTS)
        .find(one => one.slice(0, 2) === language) || 'en';
    words = TEXTS[known];
    document.documentElement.lang = known;
    find('download').textContent = words.download;
    find('copy').textContent = words.copy;
}

function applyContext({ locale, theme } = {}) {
    if (locale) {
        setLanguage(locale);
    }
    if (theme) {
        document.documentElement.style.colorScheme = theme;
    }
}

function showFile(made) {
    file = made;
    find('name').textContent = made.name;
    find('buttons').hidden = false;
    say('');
}

async function showResult(result) {
    const meta = result?._meta || {};
    if (file) {
        return;
    }
    if (meta[FILE_KEY]) {
        showFile(meta[FILE_KEY]);
        return;
    }
    const id = meta[WORKING_KEY];
    if (!id) {
        say(result?.isError ? 'failed' : 'lost');
        return;
    }
    if (!isWaiting) {
        await waitForResult(id);
    }
}

async function waitForResult(id) {
    isWaiting = true;
    say('making');
    try {
        const next = await ask('tools/call', {
            name: 'wait_for', arguments: { id }
        });
        isWaiting = false;
        await showResult(next);
    } catch (err) {
        console.error('[card] the wait broke', err);
        say('lost');
    }
}

function downloadByHost() {
    return ask('ui/download-file', {
        contents: [{
            type: 'resource',
            resource: {
                uri: 'file:///' + file.name,
                mimeType: 'application/json',
                text: file.text
            }
        }]
    });
}

async function downloadByChatGpt() {
    const { fileId } = await window.openai.uploadFile(
        new File([file.text], file.name, { type: 'application/json' })
    );
    const { downloadUrl } =
        await window.openai.getFileDownloadUrl({ fileId });
    await window.openai.openExternal({
        href: downloadUrl, redirectUrl: false
    });
}

function downloadByLink() {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(
        new Blob([file.text], { type: 'application/json' })
    );
    link.download = file.name;
    document.body.append(link);
    link.click();
    link.remove();
}

async function download() {
    const openai = window.openai || {};
    const ways = [
        capabilities.downloadFile && downloadByHost,
        openai.uploadFile && openai.getFileDownloadUrl
            && openai.openExternal && downloadByChatGpt
    ].filter(Boolean);
    for (const way of ways) {
        try {
            const result = await way();
            if (!result?.isError) {
                say('saved');
                return;
            }
            console.error('[card] the app refused the download');
        } catch (err) {
            console.error('[card] a download failed', err);
        }
    }
    downloadByLink();
    say('blocked');
}

async function copy() {
    try {
        await navigator.clipboard.writeText(file.text);
        say('copied');
        return;
    } catch (err) {
        console.error('[card] the clipboard is closed', err);
    }
    const box = find('text');
    box.value = file.text;
    box.hidden = false;
    box.select();
    const isCopied = document.execCommand('copy');
    box.hidden = isCopied;
    say(isCopied ? 'copied' : 'byHand');
}

const once = (button, act) => button.addEventListener('click', async () => {
    button.disabled = true;
    try {
        await act();
    } finally {
        button.disabled = false;
    }
});

function settle({ id, error, result }) {
    const { resolve, reject } = waiting.get(id);
    waiting.delete(id);
    if (error) {
        reject(new Error(error.message));
        return;
    }
    resolve(result);
}

const NOTIFICATIONS = new Map([
    ['ui/notifications/tool-result', showResult],
    ['ui/notifications/tool-cancelled', () => say('failed')],
    ['ui/notifications/host-context-changed', applyContext]
]);

window.addEventListener('message', ({ source, data }) => {
    if (source !== window.parent || data?.jsonrpc !== '2.0') {
        return;
    }
    const notify = NOTIFICATIONS.get(data.method);
    if (notify) {
        void notify(data.params);
    } else if (data.method && data.id !== undefined) {
        post({ id: data.id, result: {} });
    } else if (waiting.has(data.id)) {
        settle(data);
    }
});

once(find('download'), download);
once(find('copy'), copy);
setLanguage(navigator.language);
say('making');

new ResizeObserver(() => post({
    method: 'ui/notifications/size-changed',
    params: {
        width: document.documentElement.scrollWidth,
        height: Math.ceil(document.body.getBoundingClientRect().height)
    }
})).observe(document.body);

ask('ui/initialize', {
    protocolVersion: '2026-01-26',
    appInfo: { name: 'pitjob', version: '1' },
    appCapabilities: {}
}).then(({ hostCapabilities, hostContext }) => {
    capabilities = hostCapabilities || {};
    applyContext(hostContext);
    say(file ? '' : 'making');
    post({ method: 'ui/notifications/initialized' });
}).catch(err => console.error('[card] the app did not answer', err));
`;

export const cardPage = (): string => `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>pitjob</title>
<style>${STYLE}</style>
<div id="name"></div>
<div id="buttons" hidden>
<button id="download"></button>
<button id="copy"></button>
</div>
<div id="status" role="status"></div>
<textarea id="text" readonly hidden></textarea>
<script type="module">
const TEXTS = ${JSON.stringify(TEXTS)};
const FILE_KEY = '${FILE_KEY}';
const WORKING_KEY = '${WORKING_KEY}';
${SCRIPT}</script>
</html>
`;
