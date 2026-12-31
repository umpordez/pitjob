import type { Seniority } from '#shared/facts.js';
import { Phrases } from '#shared/parser/phrases.js';

export const ROLE_WORDS = [
    'engineer', 'developer', 'programmer', 'desenvolvedor',
    'desenvolvedora', 'engenheiro', 'engenheira', 'dev', 'programador',
    'programadora', 'desarrollador', 'desarrolladora', 'ingeniero',
    'ingeniera', 'fullstack', 'full stack', 'tech lead'
];

export const WORDS_WITHOUT_ROLE = new Set([
    'senior', 'sr', 'junior', 'jr', 'mid', 'staff', 'principal', 'lead',
    'head', 'remote', 'the', 'and', 'of', 'for', 'with', 'in', 'at', 'de',
    'pleno', 'i', 'ii', 'iii'
]);

export const SENIORITY_WORDS: [Seniority, Phrases][] = [
    ['staff', new Phrases(['staff', 'principal', 'distinguished'])],
    ['lead', new Phrases(['lead', 'head', 'manager', 'director', 'líder'])],
    ['senior', new Phrases(['senior', 'sr', 'sênior', 'iii'])],
    ['mid', new Phrases(['mid', 'mid-level', 'pleno', 'ii'])],
    ['junior', new Phrases([
        'junior', 'jr', 'júnior', 'intern', 'internship', 'estágio',
        'trainee'
    ])]
];
