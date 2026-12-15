// What a posting says about itself, read without an AI the moment it
// comes in, so every job can be filtered by it. The AI corrects it
// when it scores the job.

export const SENIORITIES = ['junior', 'mid', 'senior', 'staff', 'lead'] as const;

export type Seniority = typeof SENIORITIES[number];

export const CONTRACTS = ['contractor', 'employee'] as const;

export type Contract = typeof CONTRACTS[number];

/**
 * company: who posts is who the work is for.
 * agency: a staffing or outsourcing firm that places people with its
 * clients; the client is often not named.
 */
export const HIRERS = ['company', 'agency'] as const;

export type Hirer = typeof HIRERS[number];

export const REGIONS = [
    'brazil', 'latam', 'americas', 'worldwide', 'us', 'canada', 'europe',
    'asia'
] as const;

export type Region = typeof REGIONS[number];

export interface Facts {
    /** As postings write them: "Node.js", "React Native". */
    skills: string[];
    regions: Region[];
    seniority: Seniority | '';
    contract: Contract | '';
    hirer: Hirer | '';
}

const SKILLS: [string, RegExp][] = [
    ['Node.js', /\bnode(?:\.?js)?\b/i],
    ['TypeScript', /\btypescript\b/i],
    ['JavaScript', /\bjavascript\b/i],
    ['React Native', /\breact[- ]native\b/i],
    ['React', /\breact(?:\.?js)?\b(?![- ]native)/i],
    ['Next.js', /\bnext\.?js\b/i],
    ['Vue', /\bvue(?:\.?js)?\b/i],
    ['Angular', /\bangular\b/i],
    ['Svelte', /\bsvelte/i],
    ['NestJS', /\bnest\.?js\b/i],
    ['Express', /\bexpress(?:\.js)?\b(?! (?:your|interest|consent))/i],
    ['GraphQL', /\bgraphql\b/i],
    ['Python', /\bpython\b/i],
    ['Django', /\bdjango\b/i],
    ['Ruby on Rails', /\b(?:ruby on rails|rails)\b/i],
    ['Go', /\bgolang\b|\bGo\b(?=\s*[,/)]|\s+(?:and|or|developer|engineer))/],
    ['Java', /\bjava\b/i],
    ['Kotlin', /\bkotlin\b/i],
    ['Swift', /\bswift(?:ui)?\b/i],
    ['C#/.NET', /\bc#|\.net\b|\bdotnet\b/i],
    ['PHP', /\bphp\b/i],
    ['Laravel', /\blaravel\b/i],
    ['Rust', /\brust\b/i],
    ['Elixir', /\belixir\b/i],
    ['Scala', /\bscala\b/i],
    ['C++', /\bc\+\+/i],
    ['PostgreSQL', /\bpostgres(?:ql)?\b/i],
    ['MySQL', /\bmysql\b/i],
    ['SQL Server', /\b(?:sql server|mssql|t-sql)\b/i],
    ['MongoDB', /\bmongo(?:db)?\b/i],
    ['Redis', /\bredis\b/i],
    ['Elasticsearch', /\belastic ?search\b/i],
    ['Kafka', /\bkafka\b/i],
    ['RabbitMQ', /\brabbitmq\b/i],
    ['AWS', /\baws\b|\bamazon web services\b/i],
    ['GCP', /\bgcp\b|\bgoogle cloud\b/i],
    ['Azure', /\bazure\b/i],
    ['Docker', /\bdocker\b/i],
    ['Kubernetes', /\bkubernetes\b|\bk8s\b/i],
    ['Terraform', /\bterraform\b/i],
    ['Linux', /\blinux\b/i],
    ['iOS', /\biOS\b/],
    ['Android', /\bandroid\b/i],
    ['Flutter', /\bflutter\b/i],
    ['Tailwind', /\btailwind/i],
    ['Solidity', /\bsolidity\b/i],
    ['LLM', /\bllms?\b|\bgenerative ai\b|\bgen ?ai\b/i],
    ['SQL', /\bsql\b(?! server)/i]
];

const MAX_SKILLS = 10;

const REGION_WORDS: [Region, RegExp][] = [
    ['brazil', /\bbra[sz]il\b|\bbrazilian\b|\bS[ãa]o Paulo\b/i],
    ['latam', new RegExp(
        '\\blatam\\b|\\blatin america\\b|\\bam[ée]rica latina\\b'
        + '|\\bsouth america\\b', 'i'
    )],
    ['americas', /\bamericas\b|\bAMER\b|\bnorth and south america\b/],
    ['worldwide', /\bworldwide\b|\banywhere\b|\bglobal(?:ly)?\b/i],
    ['us', /\bunited states\b|\bUSA?\b|\bU\.S\.|\bNorth America\b/],
    ['canada', /\bcanada\b/i],
    ['europe', /\beurope\b|\bEMEA\b|\bEU\b|\bUK\b|\bunited kingdom\b/],
    ['asia', /\basia\b|\bAPAC\b|\bindia\b/i]
];

// Said in the text and not in the location line, only these mean it.
const REGIONS_IN_TEXT: Region[] = ['brazil', 'latam'];

const SENIORITY_WORDS: [Seniority, RegExp][] = [
    ['staff', /\b(?:staff|principal|distinguished)\b/i],
    ['lead', /\b(?:lead|head|manager|director|l[íi]der)\b/i],
    ['senior', /\b(?:senior|sr\.?|s[êe]nior|iii)\b/i],
    ['mid', /\b(?:mid(?:-level)?|pleno|ii)\b/i],
    ['junior', new RegExp(
        '\\b(?:junior|jr\\.?|j[úu]nior|intern(?:ship)?|est[áa]gio|trainee)\\b',
        'i'
    )]
];

const CONTRACTOR =
    /\b(?:contractor|contract(?:-to-hire)?|freelance|1099)\b|\b(?-i:PJ|B2B)\b/i;
const EMPLOYEE =
    /\b(?:full[- ]time employee|permanent)\b|\b(?-i:CLT|W-?2)\b/i;

const AGENCY_NAMES = new RegExp('^(?:' + [
    'turing', 'toptal', 'bairesdev', 'x-?team', 'truelogic', 'crossover',
    'andela', 'arc(?:\\.dev)?', 'braintrust', 'g2i', 'oowlish', 'nearsure',
    'revelo', 'terminal', 'lemon\\.?io', 'proxify', 'gun\\.io', 'uplers',
    'wizeline', 'ci&t', 'ciandt', 'jobgether', 'remotely', 'howdy',
    'tecla', 'bluecoding', 'scopic', 'agility\\.?io', 'conetic.*',
    'puzzle.*', 'latamcent', 'silver'
].join('|') + ')$', 'i');

const AGENCY_WORDS = new RegExp([
    'one of our (?:clients|partners)', 'our client is\\b',
    'on behalf of (?:our|a) client', 'for a client', 'client projects',
    'nosso cliente', 'nossos clientes', 'staffing', 'staff augmentation',
    'outsourcing', 'nearshore', 'talent (?:network|marketplace|cloud)',
    'recruit(?:ing|ment) (?:agency|firm)', 'consultoria',
    'matches? (?:you|engineers|developers) with'
].join('|'), 'i');

/** What to read: the text of a posting as it was found. */
export interface Readable {
    title: string;
    company: string;
    location: string;
    description: string;
}

export function readFacts(job: Readable): Facts {
    const text = `${job.title}\n${job.description}`;
    const inTitle = (_label: string, pattern: RegExp) =>
        pattern.test(job.title) ? 0 : 1;
    const skills = SKILLS
        .filter(([, pattern]) => pattern.test(text))
        // What the title names comes first.
        .sort((a, b) => inTitle(...a) - inTitle(...b))
        .map(([label]) => label);

    const regions = REGION_WORDS.filter(([region, pattern]) =>
        pattern.test(`${job.title} ${job.location}`)
        || (REGIONS_IN_TEXT.includes(region) && pattern.test(text)))
        .map(([region]) => region);

    return {
        // "SQL" says nothing next to "PostgreSQL".
        skills: skills.filter(skill => skill !== 'SQL'
            || !skills.some(other => /SQL./.test(other) || other === 'MySQL'))
            .slice(0, MAX_SKILLS),
        regions,
        seniority: SENIORITY_WORDS
            .find(([, pattern]) => pattern.test(job.title))?.[0] ?? '',
        contract: CONTRACTOR.test(text)
            ? 'contractor'
            : EMPLOYEE.test(text) ? 'employee' : '',
        hirer: AGENCY_NAMES.test(job.company.trim())
            || AGENCY_WORDS.test(job.description)
            ? 'agency'
            : ''
    };
}

/**
 * Where "open posting" takes them:
 * apply: the company's own applicant system, where one applies;
 * board: a job board's copy of the posting, one more click away;
 * site: another site, most often the company's.
 */
export type LinkKind = 'apply' | 'board' | 'site';

const hosts = (names: string[]) => new RegExp(
    `(?:${names.join('|').replace(/\./g, '\\.')})$`
);

const APPLY_HOSTS = hosts([
    'greenhouse.io', 'lever.co', 'ashbyhq.com', 'workable.com',
    'recruitee.com', 'smartrecruiters.com', 'bamboohr.com',
    'teamtailor.com', 'breezy.hr', 'jobvite.com', 'icims.com',
    'myworkdayjobs.com', 'gupy.io', 'inhire.app', 'rippling.com',
    'pinpointhq.com'
]);
const BOARD_HOSTS = hosts([
    'remoteok.com', 'weworkremotely.com', 'himalayas.app', 'jobicy.com',
    'remotive.com', 'workingnomads.com', 'realworkfromanywhere.com',
    'getonbrd.com', 'ycombinator.com', 'github.com', 'linkedin.com',
    'indeed.com', 'glassdoor.com', 'wellfound.com',
    'remoterocketship.com', 'jobgether.com', 'remote.co', 'flexjobs.com',
    'ziprecruiter.com', 'builtin.com', 'programathor.com.br',
    'remotar.com.br', 'trampos.co'
]);

export function linkTo(url: string): { host: string; kind: LinkKind } | null {
    if (!URL.canParse(url)) {
        return null;
    }
    const host = new URL(url).hostname.replace(/^www\./, '');
    return {
        host,
        kind: APPLY_HOSTS.test(host)
            ? 'apply'
            : BOARD_HOSTS.test(host) ? 'board' : 'site'
    };
}
