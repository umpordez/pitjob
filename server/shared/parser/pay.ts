import { Phrases, PlainText } from './phrases.js';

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

const CODES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'BRL', 'MXN']
    .map(code => [code, new Phrases([code])] as const);
const SYMBOLS = [['R$', 'BRL'], ['€', 'EUR'], ['£', 'GBP'], ['$', 'USD']];

function currencyOf(salary: string): string {
    const text = new PlainText(salary);
    const [, currency = ''] =
        SYMBOLS.find(([symbol = '']) => salary.includes(symbol)) ?? [];
    return CODES.find(([, code]) => code.areIn(text))?.[0] ?? currency;
}

const A_MONTH = new Phrases(['month*', 'mo', 'mês', 'mensal*']);
const AN_HOUR = new Phrases(['hour*', 'hr', '/h', '/ h']);
const A_YEAR = new Phrases(['year*', 'annu*', 'yr']);

export function monthlyPay(salary: string): MonthlyPay | null {
    const text = new PlainText(salary);
    const currency = currencyOf(salary);
    const found = RANGE.exec(salary);
    if (!currency || !found || A_MONTH.areIn(text)) {
        return null;
    }
    const [, low = '', lowK, high, highK] = found;
    const min = toNumber(low, !!(lowK || highK));
    const max = high ? toNumber(high, !!(highK || lowK)) : min;
    const byHour = AN_HOUR.areIn(text) && max < 1000;
    const byYear = A_YEAR.areIn(text) || currency !== 'BRL';
    if (!byHour && !(byYear && min >= MIN_YEARLY_PAY)) {
        return null;
    }
    const month = (amount: number) =>
        Math.round((byHour ? amount * HOURS_A_MONTH : amount / 12) / 100) * 100;
    return min > 0 && max >= min
        ? { currency, min: month(min), max: month(max) }
        : null;
}
