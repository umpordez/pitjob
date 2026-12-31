import { AnyOf, everyMix, Near, Phrases } from '#shared/parser/phrases.js';

const DIGITS = ['2', '3', '4', '5', '6', '7', '8', '9'];

export const POOL_TITLE = new Phrases([
    ...everyMix(
        ['talent'], ['pool', 'community', 'pipeline', 'bank', 'network']
    ),
    ...everyMix(
        ['future'],
        [
            'opportunity', 'opportunities', 'opening', 'openings', 'role',
            'roles'
        ]
    ),
    'general application', 'general interest', 'open application',
    'expression of interest', 'expressions of interest',
    'speculative application', 'evergreen', 'always hiring',
    'banco de talentos', 'banco de currículos', 'candidatura espontânea',
    'cadastro reserva', 'cadastro de reserva', 'vaga futura', 'vagas futuras'
]);

export const NOT_OPEN = new Phrases([
    ...everyMix(
        ['not'], ['', 'for', 'tied to'], ['', 'a', 'an'],
        ['current', 'existing', 'active'], ['vacancy', 'opening']
    ),
    ...everyMix(['proactively building'], ['our', 'a'], ['pipeline']),
    ...everyMix(['building'], ['our', 'a'], ['talent pool', 'talent pipeline']),
    ...everyMix(
        ['join', 'joining'], ['our talent pool', 'our talent community']
    ),
    ...everyMix(
        ['anticipate'], ['', 'beginning'], ['', 'formal'], ['hiring'],
        ['next', 'later', 'in']
    ),
    ...everyMix(
        ['não se trata de', 'não é'], ['uma vaga'], ['aberta', 'imediata']
    ),
    'future opportunity that may not', 'this is an evergreen',
    'para futuras vagas', 'para futuras oportunidades',
    'para oportunidades futuras', 'formação de banco*'
]);

export const ALWAYS = new Phrases([
    ...everyMix(
        ['we\'re always', 'we are always'],
        ['hiring', 'recruiting', 'on the lookout']
    ),
    ...everyMix(['ongoing', 'rolling', 'continuous'], ['recruitment']),
    ...everyMix(
        ['estamos sempre'], ['em busca', 'contratando', 'procurando']
    ),
    'always hiring'
]);

export const EXISTING = new Phrases(everyMix(
    ['for', 'fill'], ['a', 'an'], ['', 'active,', 'current,', 'open,'],
    ['existing', 'current', 'active'], ['vacancy', 'opening', 'position']
));

export const URGENT = new Phrases([
    ...everyMix(
        ['start', 'starting'],
        ['immediately', 'asap', 'as soon as possible', 'right away']
    ),
    ...everyMix(
        ['immediate'], ['start', 'hire', 'joiner', 'joiners', 'availability']
    ),
    ...everyMix(['urgent'], ['hire', 'hiring need', 'role']),
    ...everyMix(['hiring'], ['urgently', 'immediately', 'asap']),
    ...everyMix(
        ['início', 'começo', 'contratação'], ['imediato', 'imediata']
    ),
    'available immediately', 'available to start immediately',
    'urgently hiring', 'vaga urgente', 'contrata-se com urgência',
    'disponibilidade imediata'
]);

export const BACKFILL = new Phrases([
    ...everyMix(
        ['this'], ['', 'role', 'position'], ['is a'],
        ['backfill', 'replacement']
    ),
    ...everyMix(['backfill'], ['role', 'position', 'hire', 'for a']),
    ...everyMix(['replacement'], ['hire', 'role', 'position']),
    ...everyMix(
        ['maternity', 'paternity', 'parental'], ['', 'leave'], ['cover']
    ),
    ...everyMix(['vaga', 'posição'], ['de substituição']),
    'em substituição a*'
]);

export const FIRST_TITLE = new AnyOf(
    new Near(
        ['founding', 'first', '1st'], ['engineer', 'developer', 'hire'],
        { maxChars: 200 }
    ),
    new Phrases(everyMix(
        ['primeiro', 'primeira'], ['engenheir*', 'desenvolvedor*', 'dev']
    ))
);

export const FIRST = new AnyOf(
    new Near(
        everyMix(
            ['as', 'be', 'become', 'hiring', 'for'], ['our', 'the', 'a'],
            ['founding', 'first', 'second', '1st', '2nd']
        ),
        ['engineer', 'developer', 'technical hire', 'engineering hire'],
        { maxChars: 25, stopAt: '.,;:!?()/' }
    ),
    new Near(
        everyMix(
            ['report', 'reports', 'reporting', 'work', 'working'],
            ['directly'], ['to', 'with']
        ),
        [
            'founder', 'founders', 'cofounder', 'cofounders', 'co-founder',
            'co-founders', 'ceo', 'cto'
        ],
        { maxChars: ' the '.length }
    ),
    new Near(
        everyMix(['direto', 'diretamente'], ['com', 'ao', 'aos']),
        ['fundador', 'fundadores', 'sócio', 'sócios', 'cto', 'ceo'],
        { maxChars: ' os '.length }
    )
);

export const SEVERAL = new Phrases([
    ...everyMix(
        ['multiple', 'several', 'two', 'three', 'four', ...DIGITS],
        ['', 'open'], ['openings', 'vacancies', 'seats']
    ),
    ...everyMix(
        ['hiring for'], ['multiple', 'several', 'two', 'three'],
        ['positions', 'roles']
    ),
    ...everyMix(['várias', 'duas', 'três', ...DIGITS], ['vagas']),
    ...DIGITS.map(digit => `(x${digit})`)
]);

export const PAY_TO_WORK = new AnyOf(
    new Near(
        ['pay a', 'pay an', 'pay the'],
        everyMix(
            [
                'registration', 'application', 'training', 'onboarding',
                'processing'
            ],
            ['fee']
        ),
        { maxChars: 25, stopAt: '.,;:!?' }
    ),
    new Near(
        everyMix(
            ['buy', 'purchase'], ['', 'your', 'the'], ['', 'own'],
            ['equipment']
        ),
        ['reimburs*'], { maxChars: 60 }
    ),
    new Near(
        ['pagar', 'pagamento de', 'pagamento da', 'cobramos'],
        ['taxa', 'taxas'], { maxChars: 20 }
    ),
    new Phrases([
        ...everyMix(['deposit'], ['the', 'a', 'this'], ['check', 'cheque']),
        ...everyMix(['taxa de'], ['inscrição', 'liberação', 'cadastro']),
        'refundable deposit', 'refundable fee'
    ])
);

export const CHAT_ONLY = new AnyOf(
    new Phrases(['t.me/*', 'wa.me/*', 'chat.whatsapp.com/*']),
    new Near(
        ['contact', 'message', 'reach', 'text', 'dm', 'apply', 'interview'],
        ['telegram', 'whatsapp'], { maxChars: 30 }
    ),
    new Near(
        ['chame*', 'envie*', 'mande*', 'contato*', 'candidat*'],
        ['whatsapp', 'whats app', 'zap', 'telegram'], { maxChars: 40 }
    )
);

export const FREE_MAIL = new Phrases([
    '@gmail.com', '@googlemail.com', '@outlook.com', '@hotmail.com',
    '@yahoo.com', '@proton.me', '@protonmail.com', '@icloud.com',
    '@bol.com.br', '@uol.com.br'
]);

export const SHORT_LINK = new Phrases([
    'bit.ly/*', 'tinyurl.com/*', 't.ly/*', 'cutt.ly/*', 'rb.gy/*', 'is.gd/*',
    'shorturl.at/*'
]);

export const ID_FIRST = new AnyOf(
    new Near(
        ['send', 'provide', 'submit', 'upload'],
        [
            'passport', 'bank account', 'bank details', 'social security',
            'id card',
            ...everyMix(['driver\'s', 'drivers'], ['license', 'licence'])
        ],
        { maxChars: 40 }
    ),
    new Near(
        ['envie', 'enviar', 'mande', 'mandar'],
        [
            ...everyMix(['foto do', 'foto de'], ['documento', 'rg', 'cnh']),
            'dados bancários'
        ],
        { maxChars: 40 }
    )
);

export const RUN_REPO = new Near(
    everyMix(
        ['clone', 'download', 'install', 'run'], ['the', 'this', 'our'],
        ['repo', 'repository', 'project', 'app', 'package']
    ),
    ['before', 'prior to', 'test', 'assessment', 'interview', 'apply'],
    { maxChars: 60 }
);

export const EASY_MONEY = new AnyOf(
    new Phrases([
        ...everyMix(['no experience'], ['needed', 'required', 'necessary']),
        'renda extra', 'ganhe até'
    ]),
    new Near(
        ['earn $', 'earn up to $'], everyMix(['per', 'a'], ['day', 'week']),
        { maxChars: 12 }
    )
);
