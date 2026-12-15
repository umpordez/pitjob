/** The text of a PDF, read here in the browser. */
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

/** What the file picker offers, and what `readResume` takes. */
export const RESUME_FILES = '.pdf,.docx,.txt,.md';

/** A resume as text. The file itself never leaves the browser. */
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

/** A PDF the server got from a site, in base64. */
export function readPdfText(base64: string): Promise<string> {
    return readPdf(Uint8Array.from(atob(base64), char => char.charCodeAt(0)).buffer);
}

export async function copyText(text: string): Promise<boolean> {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch (err) {
        console.error('[copy] failed', err);
        return false;
    }
}
