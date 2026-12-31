import { everyMix, Phrases } from '#shared/parser/phrases.js';

export const CONTRACTOR = new Phrases([
    'contractor', 'contractors', 'contract-to-hire', 'contract role',
    'contract position', 'contract basis', 'employment: contract',
    'freelance', 'freelancer', '1099'
], { asWritten: ['PJ', 'B2B contract'] });

export const EMPLOYEE = new Phrases(['full-time employee', 'permanent'], {
    asWritten: ['CLT', 'W2', 'W-2']
});

const AGENCIES = new Set([
    'turing', 'toptal', 'bairesdev', 'x-team', 'xteam', 'truelogic',
    'crossover', 'andela', 'arc', 'arc.dev', 'braintrust', 'g2i', 'oowlish',
    'nearsure', 'revelo', 'terminal', 'lemon.io', 'lemonio', 'proxify',
    'gun.io', 'uplers', 'wizeline', 'ci&t', 'ciandt', 'jobgether',
    'remotely', 'howdy', 'tecla', 'bluecoding', 'scopic', 'agility.io',
    'agilityio', 'latamcent', 'silver'
]);
const AGENCY_STARTS = ['conetic', 'puzzle'];

export function isAgencyName(company: string): boolean {
    const name = company.trim().toLowerCase();
    return AGENCIES.has(name)
        || AGENCY_STARTS.some(start => name.startsWith(start));
}

export const AGENCY_WORDS = new Phrases([
    ...everyMix(['one of our'], ['clients', 'partners']),
    ...everyMix(['on behalf of'], ['our', 'a'], ['client*']),
    ...everyMix(['talent'], ['network*', 'marketplace*', 'cloud*']),
    ...everyMix(['recruiting', 'recruitment'], ['agency', 'firm*']),
    ...everyMix(
        ['match', 'matches'], ['you', 'engineers', 'developers'], ['with*']
    ),
    'our client is', 'for a client*', 'client projects', 'nosso cliente*',
    'nossos clientes', 'staffing', 'staff augmentation', 'outsourcing',
    'nearshore*', 'consultoria*'
]);
