import assert from 'node:assert/strict';
import { test } from 'node:test';
import { monthlyPay } from '../shared/pay.js';

test('pay by the month, from a year or an hour', () => {
    const cases: [string, string | null][] = [
        ['USD 90,000 - 160,000 / yearly', 'USD 7500 13300'],
        ['$240K – $290K', 'USD 20000 24200'],
        ['$127.2K – $254.4K • Offers Equity • Offers Bonus', 'USD 10600 21200'],
        ['$166,900—$242,400 USD base per year, plus bonus', 'USD 13900 20200'],
        ['$160,000 - $195,000 CAD', 'CAD 13300 16300'],
        ['€90k–110k + VSOP', 'EUR 7500 9200'],
        ['$50-60K', 'USD 4200 5000'],
        ['USD 65 - 120 / hour', 'USD 10400 19200'],
        ['$65 per hour', 'USD 10400 10400'],
        // By the month already.
        ['$6,000 – $9,000 / month', null],
        // It can be one or the other.
        ['USD 8,000', null],
        ['R$ 40.000', null],
        ['1.5-5% equity, 12-20 hrs weekly', null],
        ['Salary in USD (no amount listed)', null],
        ['', null]
    ];
    for (const [salary, expected] of cases) {
        const pay = monthlyPay(salary);
        assert.equal(
            pay && `${pay.currency} ${pay.min} ${pay.max}`, expected, salary
        );
    }
});
