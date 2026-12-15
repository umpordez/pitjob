// Signs that a text was written by an AI, found without asking one:
// it runs in the browser as the person types.
//
// No single sign proves anything, and the signs change with each
// generation of models: the lists come from doc/research/
// resume-and-ai-wording.md and are meant to be revised. What counts is
// how many there are for the size of the text.

/**
 * dash: a dash doing the work of a comma or a period.
 * word: words models overuse and people rarely write.
 * phrase: stock phrases, openers and closers.
 * structure: sentence shapes ("not only… but also", ", ensuring…").
 * weak: common in honest technical writing too; a sign only in number.
 */
export const TELL_KINDS = [
    'dash', 'word', 'phrase', 'structure', 'weak'
] as const;

export type TellKind = typeof TELL_KINDS[number];

export interface Tell {
    kind: TellKind;
    /** The exact piece of the text. */
    quote: string;
    /** Where it starts. */
    index: number;
    /** The line it is in, to show around it. */
    line: string;
}

export const TELL_LEVELS = ['clean', 'some', 'heavy'] as const;

/** How the whole text reads, from how dense the signs are. */
export type TellLevel = typeof TELL_LEVELS[number];

const WORDS = [
    // English
    'delv(?:e|es|ed|ing)', 'underscor(?:e|es|ed|ing)',
    'showcas(?:e|es|ed|ing)', 'foster(?:s|ed|ing)?', 'garner(?:ed|ing)?',
    'bolster(?:ed|ing)?', 'spearhead(?:ed|ing)?',
    'orchestrat(?:e|ed|ing)', 'embark(?:ed|ing)?', 'elevat(?:e|ed|ing)',
    'harness(?:ed|ing)?', 'empower(?:s|ed|ing)?',
    'revolutioniz(?:e|ed|ing)', 'cultivat(?:e|ed|ing)', 'pivotal',
    'intricate', 'vibrant', 'meticulous(?:ly)?', 'seamless(?:ly)?',
    'groundbreaking', 'transformative', 'multifaceted', 'cutting[- ]edge',
    'unwavering', 'invaluable', 'noteworthy', 'ever[- ]evolving',
    'holistic', 'visionary', 'tapestry', 'realm', 'testament',
    'synerg(?:y|ies)', 'intricacies', 'interplay', 'game[- ]chang(?:er|ing)',
    'thought leader', 'cornerstone', 'world[- ]class', 'best[- ]in[- ]class',
    'fast[- ]paced', 'thrilled',
    // Portuguese
    'meticulos[oa]s?', 'disruptiv[oa]s?', 'transformador(?:a|es|as)?',
    'alavanc(?:ar|ou|ando|amos)', 'fomentar', 'potencializ(?:ar|ou|ando)',
    'sinergia', 'proativ[oa]', 'de ponta', 'perfil dinâmico'
];

const PHRASES = [
    // English
    'plays? an? (?:crucial|pivotal|vital|key) role', 'a testament to',
    'at the intersection of', "in today's [\\w-]+(?: [\\w-]+)? world",
    'proven track record', 'results[- ](?:driven|oriented)',
    'detail[- ]oriented', 'passion(?:ate)? (?:for|about)',
    'commitment to excellence', 'wealth of experience',
    'navigating the complexities', 'the evolving landscape',
    'valuable insights', "it'?s (?:important|worth|crucial) to not(?:e|ing)",
    'this matters because', 'innovative solutions?',
    '(?:proven|demonstrated|strong) ability to', 'more than (?:just|simply)',
    'i am writing to express', 'i hope this (?:message|email) finds you',
    'i am (?:excited|thrilled) to apply', 'i am confident that my',
    'i look forward to the opportunity', 'thank you for your time and '
    + 'consideration', 'i would welcome the (?:chance|opportunity)',
    'make a meaningful (?:impact|contribution)', 'eager to contribute',
    'with a passion for', 'as a seasoned', '^(?:moreover|furthermore|'
    + 'additionally|in conclusion|in summary|overall),',
    // Portuguese
    'vale ressaltar', 'é importante (?:notar|observar|destacar) que',
    'diante do exposto', 'desempenha um papel (?:crucial|fundamental)',
    'apaixonad[oa] por', 'orientad[oa] (?:a|para) resultados',
    'foco em resultados', 'focad[oa] em resultados',
    'pensar fora da caixa', '(?:sólida|vasta) experiência',
    'soluções inovadoras', 'histórico comprovado',
    'no cenário atual', 'cenário em constante evolução',
    'venho por meio dest[ae]', 'espero que esta mensagem',
    '^(?:além disso|em suma|em conclusão|concluindo|por conseguinte),'
];

const STRUCTURES = [
    'not (?:only|just|merely)\\b[^.;\\n]{1,80}\\bbut(?: also)?',
    "(?:it'?s|this is|that'?s) not (?:just |merely |about )?"
    + "[^.,;\\n]{1,60}[,;] ?(?:it'?s|it is)",
    // ", ensuring scalability": a tail that adds no fact.
    ',\\s(?:ensuring|enabling|driving|enhancing|fostering|highlighting'
    + '|showcasing|demonstrating|underscoring|emphasizing|reflecting)\\b',
    // Three adjectives in a row, for the rhythm.
    '\\w+(?:ive|ous|able|ful|ent|ant),'
    + ' \\w+(?:ive|ous|able|ful|ent|ant),? and \\w+',
    '(?:serves?|stands?|functions?) as (?:a|an|the)',
    'não (?:apenas|só|somente)\\b[^.;\\n]{1,80}\\bmas (?:também|sim)',
    ',\\s(?:garantindo|assegurando|promovendo|impulsionando|otimizando'
    + '|demonstrando|destacando)\\b'
];

// Fine words that models lean on. One means nothing.
const WEAK = [
    'leverag(?:e|es|ed|ing)', 'streamlin(?:e|ed|ing)', 'utiliz(?:e|ed|ing)',
    'robust', 'comprehensive', 'innovative', 'dynamic', 'crucial',
    'passionate', 'successfully', 'significantly', 'facilitat(?:e|ed|ing)',
    'stakeholders', 'best practices', 'cross[- ]functional',
    'robust[oa]s?', 'abrangentes?', 'inovador(?:a|es|as)?',
    'dinâmic[oa]s?', 'impulsion(?:ar|ou|ando)'
];

const whole = (words: string[], flags: string) => new RegExp(
    `(?<![\\p{L}-])(?:${words.join('|')})(?![\\p{L}-])`, flags
);

const PATTERNS: [TellKind, RegExp][] = [
    // A long dash between words. Not between numbers: "2012 – 2027".
    ['dash', /(?<=[^\s\d]) ?[—–] ?(?=[^\s\d])| -- /g],
    ['word', whole(WORDS, 'giu')],
    ['phrase', whole(PHRASES, 'gimu')],
    ['structure', new RegExp(STRUCTURES.join('|'), 'giu')],
    ['weak', whole(WEAK, 'giu')]
];

// "Built the API - it now serves…": a hyphen doing the job of a long
// dash. Only in a sentence, since "Company - Role" lines are fine.
const HYPHEN = /(?<=\p{L}) - (?=\p{L})/gu;
const SENTENCE_WORDS = 9;

function lineAt(text: string, index: number): string {
    const start = text.lastIndexOf('\n', index - 1) + 1;
    const end = text.indexOf('\n', index);
    return text.slice(start, end < 0 ? text.length : end).trim();
}

/** Every sign in the text, in the order they appear. */
export function findTells(text: string): Tell[] {
    const tells: Tell[] = [];
    for (const [kind, pattern] of PATTERNS) {
        for (const match of text.matchAll(pattern)) {
            tells.push({
                kind,
                quote: match[0],
                index: match.index,
                line: lineAt(text, match.index)
            });
        }
    }
    for (const match of text.matchAll(HYPHEN)) {
        const line = lineAt(text, match.index);
        if (line.split(/\s+/).length >= SENTENCE_WORDS) {
            tells.push({
                kind: 'dash', quote: match[0], index: match.index, line
            });
        }
    }
    return tells.sort((a, b) => a.index - b.index);
}

// Signs per 100 words. A weak one counts a third.
const SOME = 0.4;
const HEAVY = 1.5;

/** One slip in a long resume is "some"; a pattern is "heavy". */
export function tellLevel(text: string, tells = findTells(text)): TellLevel {
    const words = text.split(/\s+/).filter(Boolean).length;
    if (!words || !tells.length) {
        return 'clean';
    }
    const weight = tells.reduce(
        (sum, tell) => sum + (tell.kind === 'weak' ? 1 / 3 : 1), 0
    );
    const density = weight / Math.max(words, 60) * 100;
    return density >= HEAVY ? 'heavy' : density >= SOME ? 'some' : 'clean';
}
