// What a posting says about itself, read without an AI the moment it
// comes in, so every job can be filtered by it. The AI corrects it
// when it scores the job.

export const SENIORITIES = [
    'junior', 'mid', 'senior', 'staff', 'lead'
] as const;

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
    /** The kind of business or of work: "Payments", "Edtech". */
    areas: string[];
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
    ['Ruby on Rails', /\b(?:ruby|rails)\b/i],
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

const AREAS: [string, RegExp][] = [
    ['Payments', new RegExp(
        '\\bpayments?\\b|\\bcheckout\\b|\\bbilling\\b|\\bpix\\b|\\bstripe\\b'
        + '|\\basaas\\b|\\bsubscriptions?\\b|\\bpagamentos?\\b', 'i'
    )],
    ['Fintech', /\bfintech\b|\bbanking\b|\bneobank\b|\blending\b|\bfinancial services\b/i],
    ['Crypto', /\bcrypto|\bblockchain\b|\bweb3\b|\bstablecoin|\bdefi\b/i],
    ['E-commerce', /\be-?commerce\b|\bmarketplace\b|\bshopify\b|\bstorefront\b/i],
    ['Edtech', new RegExp(
        '\\bed-?tech\\b|\\be-?learning\\b|\\bonline courses?\\b|\\bstudents\\b'
        + '|\\bcursos\\b|\\balunos\\b|\\bensino\\b', 'i'
    )],
    ['Healthcare', /\bhealth(?:care|tech)\b|\bmedical\b|\bpatients?\b|\bclinic(?:al|s)?\b/i],
    ['Automotive', /\bautomotive\b|\bdealerships?\b|\bvehicles?\b/i],
    ['Integrations', new RegExp(
        '\\bintegrations?\\b|\\bthird[- ]party apis?\\b|\\bwebhooks?\\b'
        + '|\\bsoap\\b|\\berp\\b|\\bintegra[çc][õo]es\\b', 'i'
    )],
    ['Mobile', /\bmobile\b|\biOS\b|\bandroid\b|\breact[- ]native\b|\bapp store\b/i],
    ['Developer tools', /\bdeveloper (?:tools?|platform|experience)\b|\bdevtools\b|\bsdks?\b/i],
    ['AI', /\bllms?\b|\bai agents?\b|\bmachine learning\b|\bgenerative ai\b|\bagentic\b/i],
    ['Data', /\betl\b|\bdata pipelines?\b|\bdata warehouse\b|\banalytics\b/i],
    ['Infrastructure', /\bdevops\b|\bsre\b|\bplatform engineer|\binfrastructure engineer/i],
    ['Real time', /\bwebsockets?\b|\breal[- ]time\b|\bsocket\.io\b/i],
    ['SaaS', /\bsaas\b|\bb2b\b/i],
    ['Messaging', /\bsms\b|\btwilio\b|\bnotifications?\b|\btransactional email\b/i],
    ['Scheduling', /\bscheduling\b|\bappointments?\b|\bbooking\b|\bcalendar\b/i],
    ['Logistics', /\blogistics\b|\bshipping\b|\bfreight\b|\bsupply chain\b/i],
    ['Security', /\bcyber ?security\b|\binfosec\b|\bsecurity (?:engineer|platform|product)/i]
];

const MAX_AREAS = 5;
const ABOUT_CHARS = 1500;

/** The technologies a text names, as the dictionary writes them. */
export function skillsIn(text: string): string[] {
    return SKILLS.filter(([, pattern]) => pattern.test(text))
        .map(([label]) => label);
}

export function areasIn(text: string): string[] {
    return AREAS.filter(([, pattern]) => pattern.test(text))
        .map(([label]) => label);
}

export const AREA_NAMES = AREAS.map(([label]) => label);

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

// "Contract" alone is also what one negotiates with customers.
const CONTRACTOR = new RegExp(
    '\\b(?:contractors?|contract(?:-to-hire| role| position| basis)'
    + '|employment: contract|freelance(?:r)?|1099)\\b', 'i'
);
const EMPLOYEE = /\b(?:full[- ]time employee|permanent)\b/i;
// These count only as written. On their own, and not as "(?-i:PJ)" in
// the ones above: Node 22 and older browsers refuse that.
const CONTRACTOR_AS_WRITTEN = /\b(?:PJ|B2B contract)\b/;
const EMPLOYEE_AS_WRITTEN = /\b(?:CLT|W-?2)\b/;

function contractOf(text: string): Contract | '' {
    if (CONTRACTOR.test(text) || CONTRACTOR_AS_WRITTEN.test(text)) {
        return 'contractor';
    }
    return EMPLOYEE.test(text) || EMPLOYEE_AS_WRITTEN.test(text)
        ? 'employee'
        : '';
}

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
        // What the company does is said at the top; further down,
        // every posting says "health" and "security" somewhere.
        areas: areasIn(text.slice(0, ABOUT_CHARS)).slice(0, MAX_AREAS),
        regions,
        seniority: SENIORITY_WORDS
            .find(([, pattern]) => pattern.test(job.title))?.[0] ?? '',
        contract: contractOf(text),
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
    'pinpointhq.com', 'gem.com', 'zohorecruit.com', 'solides.com.br'
]);
const BOARD_HOSTS = hosts([
    'remoteok.com', 'weworkremotely.com', 'himalayas.app', 'jobicy.com',
    'remotive.com', 'workingnomads.com', 'realworkfromanywhere.com',
    'getonbrd.com', 'ycombinator.com', 'github.com', 'linkedin.com',
    'indeed.com', 'glassdoor.com', 'wellfound.com',
    'remoterocketship.com', 'jobgether.com', 'remote.co', 'flexjobs.com',
    'ziprecruiter.com', 'builtin.com', 'programathor.com.br',
    'remotar.com.br', 'trampos.co', 'remoteyeah.com', 'cryptojobslist.com',
    'remotefirstjobs.com', 'cryptocurrencyjobs.co', 'usebraintrust.com',
    'freehire.me'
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

/** What a profile knows, in the words the facts of a job use. */
export interface Known {
    skills: string[];
    areas: string[];
    titles: string[];
    /** Regions a job can name and still hire them. */
    regions: Region[];
    /** Languages they do not want as the main one. */
    avoid: string[];
    /** They only want to work remotely. */
    remote: boolean;
}

const TITLE_NOISE =
    /\b(?:senior|sr|staff|lead|principal|junior|mid|the|of|and)\b/g;

const words = (title: string) => title.toLowerCase()
    .replace(/[^a-z0-9.#+ ]+/g, ' ').replace(TITLE_NOISE, ' ')
    .split(/\s+/).filter(word => word.length > 2);

// What each part weighs. They add up to 100.
const SKILL_POINTS = 45;
const TITLE_POINTS = 20;
const REGION_POINTS = 20;
const AREA_POINTS = 10;
const LEVEL_POINTS = 5;
// One skill in common is every posting; three is a stack.
const A_STACK = 3;

/**
 * 0 to 100: how much a posting looks like the profile, by its facts.
 * It is rough on purpose: it only orders what the AI has not read.
 */
// What a backend is written in: with one of these that they know, the
// avoided one next to it is likely a second language.
const BACKENDS = [
    'Node.js', 'NestJS', 'Express', 'Python', 'Django', 'Ruby on Rails',
    'Go', 'Java', 'Kotlin', 'C#/.NET', 'PHP', 'Laravel', 'Rust', 'Elixir',
    'Scala', 'C++'
];
const AVOIDED = 35;

/** The place says office, and does not say remote too. */
const isOnSite = (location: string) =>
    /\b(?:on-?site|in-office|hybrid|presencial|h[íi]brido)\b/i.test(location)
    && !/remot/i.test(location);

/** The main language of the job is one they ruled out. */
function isAvoided(
    job: Pick<Facts, 'skills'> & { title: string }, known: Known
): boolean {
    const knows = (skills: string[]) => skills.some(one =>
        BACKENDS.includes(one) && known.skills.includes(one));
    const avoids = (skills: string[]) =>
        skills.some(one => known.avoid.includes(one));
    const inTitle = skillsIn(job.title);
    return (avoids(inTitle) && !knows(inTitle))
        || (avoids(job.skills) && !knows(job.skills));
}

export function matchOf(
    job: Pick<Facts, 'skills' | 'areas' | 'regions' | 'seniority'>
        & { title: string; location: string },
    known: Known
): number {
    const have = job.skills.filter(skill => known.skills.includes(skill));
    // A posting that names no technology says nothing either way.
    const skills = job.skills.length
        ? have.length / job.skills.length
            * Math.min(1, have.length / A_STACK)
        : 0.4;
    const area = !job.areas.length
        ? 0.5
        : job.areas.some(one => known.areas.includes(one)) ? 1 : 0;

    const inTitle = words(job.title);
    const title = Math.max(0, ...known.titles.map(wanted => {
        const asked = words(wanted);
        return asked.length
            ? asked.filter(word => inTitle.includes(word)).length
                / asked.length
            : 0;
    }));

    const region = !job.regions.length
        ? 0.5
        : job.regions.some(one => known.regions.includes(one)) ? 1 : 0;
    const level = job.seniority === 'junior'
        ? 0
        : job.seniority === 'mid' ? 0.5 : 1;

    return Math.max(0, Math.round(skills * SKILL_POINTS
        + title * TITLE_POINTS + region * REGION_POINTS
        + area * AREA_POINTS + level * LEVEL_POINTS
        - (isAvoided(job, known) ? AVOIDED : 0)
        - (known.remote && isOnSite(job.location) ? AVOIDED : 0)));
}
