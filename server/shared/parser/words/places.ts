import type { Region } from '../facts.js';
import { Phrases } from '../phrases.js';

export const BRAZIL = new Phrases([
    'brazil', 'brasil', 'brazilian', 'brazilians'
]);

const LATIN_COUNTRIES = [
    'mexico', 'colombia', 'argentina', 'chile', 'peru', 'uruguay',
    'paraguay', 'ecuador', 'costa rica', 'panama', 'bolivia', 'venezuela',
    'guatemala'
];

export const LATIN_AMERICA = new Phrases([
    ...LATIN_COUNTRIES, 'latam', 'latin america*'
]);

export const UNITED_STATES = new Phrases(['united states'], {
    asWritten: ['US', 'USA']
});

export const CANADA = new Phrases(['canada']);

export const EUROPE = new Phrases([
    'portugal', 'spain', 'españa', 'germany', 'france', 'italy',
    'netherlands', 'belgium', 'ireland', 'united kingdom', 'england',
    'poland', 'romania', 'ukraine', 'sweden', 'norway', 'denmark',
    'finland', 'austria', 'switzerland', 'czech*', 'greece', 'hungary',
    'europe', 'european union', 'uk'
]);

export const ASIA = new Phrases([
    'india', 'pakistan', 'bangladesh', 'philippines', 'indonesia',
    'vietnam', 'malaysia', 'singapore', 'thailand', 'japan', 'korea', 'asia'
]);

export const PLACES_IN_TITLES = [
    'remote', 'hybrid', 'only', 'latam', 'latin america', 'americas',
    'worldwide', 'brazil', 'brasil', ...LATIN_COUNTRIES,
    'dominican republic', 'sao paulo', 'rio de janeiro', 'belo horizonte',
    'campinas', 'buenos aires', 'bogota', 'medellin', 'mexico city', 'cdmx',
    'guadalajara', 'santiago', 'lima'
];

export const REMOTE = new Phrases(['remot*']);

export const ON_SITE = new Phrases([
    'on-site', 'onsite', 'in-office', 'hybrid', 'presencial', 'híbrido'
]);

export const OPEN_PLACE = new Phrases([
    'everywhere', 'anywhere', 'prefer', 'prefers', 'preferred', 'or remote'
]);

export const REGION_WORDS: [Region, Phrases][] = [
    ['brazil', new Phrases(['brazil', 'brasil', 'brazilian', 'são paulo'])],
    ['latam', new Phrases([
        'latam', 'latin america', 'américa latina', 'south america'
    ])],
    ['americas', new Phrases([
        'americas', 'amer', 'north and south america'
    ])],
    ['worldwide', new Phrases([
        'worldwide', 'anywhere', 'global', 'globally'
    ])],
    ['us', new Phrases(['united states', 'north america'], {
        asWritten: ['US', 'USA', 'U.S.']
    })],
    ['canada', CANADA],
    ['europe', new Phrases(['europe', 'emea', 'united kingdom'], {
        asWritten: ['EU', 'UK']
    })],
    ['asia', new Phrases(['asia', 'apac', 'india'])]
];
