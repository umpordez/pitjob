/** The text of a PDF, read here in the browser: the file never leaves it. */
async function readPdf(file: File): Promise<string> {
    const pdfjs = await import('pdfjs-dist');
    const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;

    const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    const pages: string[] = [];
    for (let number = 1; number <= pdf.numPages; number++) {
        const { items } = await (await pdf.getPage(number)).getTextContent();
        pages.push(items.map(item => (
            'str' in item ? item.str + (item.hasEOL ? '\n' : '') : ''
        )).join(''));
    }
    return pages.join('\n\n').trim();
}

/** A resume as text, from a .pdf, .txt or .md file. */
export async function readResume(file: File): Promise<string> {
    return file.name.toLowerCase().endsWith('.pdf') ? readPdf(file) : file.text();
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
