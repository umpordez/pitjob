async function readPdf(data: ArrayBuffer): Promise<string> {
    const pdfjs = await import('pdfjs-dist');
    const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;

    const pdf = await pdfjs.getDocument({ data }).promise;
    const pages: string[] = [];
    for (let number = 1; number <= pdf.numPages; number++) {
        const { items } = await (await pdf.getPage(number)).getTextContent();
        pages.push(items.map(item => (
            'str' in item ? item.str + (item.hasEOL ? '\n' : '') : ''
        )).join(''));
    }
    return pages.join('\n\n').trim();
}

async function readWord(arrayBuffer: ArrayBuffer): Promise<string> {
    const { default: mammoth } = await import('mammoth');
    return (await mammoth.extractRawText({ arrayBuffer })).value
        .replace(/\n{3,}/g, '\n\n').trim();
}

export const RESUME_FILES = '.pdf,.docx,.txt,.md';

export async function readResume(file: File): Promise<string> {
    const ending = file.name.toLowerCase().split('.').pop() ?? '';
    if (!RESUME_FILES.split(',').includes(`.${ending}`)) {
        throw new Error(`Cannot read .${ending} files`);
    }
    switch (ending) {
        case 'pdf':
            return readPdf(await file.arrayBuffer());
        case 'docx':
            return readWord(await file.arrayBuffer());
        default:
            return file.text();
    }
}

export function readPdfText(base64: string): Promise<string> {
    return readPdf(Uint8Array.from(atob(base64), char => char.charCodeAt(0)).buffer);
}

export async function copyText(text: string | Promise<string>): Promise<boolean> {
    try {
        await (typeof text === 'string'
            ? navigator.clipboard.writeText(text)
            : navigator.clipboard.write([new ClipboardItem({
                'text/plain': text.then(made => new Blob([made], { type: 'text/plain' }))
            })]));
        return true;
    } catch (err) {
        console.error('[copy] failed', err);
        return false;
    }
}
