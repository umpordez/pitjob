export interface MonthlyPay {
    currency: string;
    min: number;
    max: number;
}

const AMOUNT = String.raw`(\d[\d.,]*\d|\d)\s*(k\b)?`;
const RANGE = new RegExp(
    String.raw`${AMOUNT}(?:\s*(?:-|\u2013|\u2014|to)\s*(?:[a-z]{0,3}[$€£]|[a-z]{3})?\s*${AMOUNT})?`,
    'i'
);
const HOURS_A_MONTH = 160;
const MIN_YEARLY_PAY = 30_000;

function toNumber(text: string, k: boolean): number {
    const plain = /^\d{1,3}([.,]\d{3})+$/.test(text)
        ? text.replace(/[.,]/g, '')
        : text.replace(/,(?=\d{3})/g, '').replace(',', '.');
    return Number(plain) * (k ? 1000 : 1);
}

function currencyOf(text: string): string {
    const [code] = /\b(?:USD|EUR|GBP|CAD|AUD|BRL|MXN)\b/i.exec(text) ?? [];
    if (code) {
        return code.toUpperCase();
    }
    return /R\$/.test(text) ? 'BRL'
        : text.includes('€') ? 'EUR'
            : text.includes('£') ? 'GBP'
                : text.includes('$') ? 'USD' : '';
}

export function monthlyPay(salary: string): MonthlyPay | null {
    const currency = currencyOf(salary);
    const found = RANGE.exec(salary);
    if (!currency || !found || /month|\bmo\b|m[eê]s|mensal/i.test(salary)) {
        return null;
    }
    const [, low = '', lowK, high, highK] = found;
    const min = toNumber(low, !!(lowK || highK));
    const max = high ? toNumber(high, !!(highK || lowK)) : min;
    const byHour = /hour|\bhr\b|\/\s*h\b/i.test(salary) && max < 1000;
    const byYear = /year|annu|\byr\b/i.test(salary) || currency !== 'BRL';
    if (!byHour && !(byYear && min >= MIN_YEARLY_PAY)) {
        return null;
    }
    const month = (amount: number) =>
        Math.round((byHour ? amount * HOURS_A_MONTH : amount / 12) / 100) * 100;
    return min > 0 && max >= min
        ? { currency, min: month(min), max: month(max) }
        : null;
}
