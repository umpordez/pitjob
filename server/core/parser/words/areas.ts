import { AREA_NAMES, type AreaName } from '#shared/facts.js';
import { Phrases } from '#shared/parser/phrases.js';

const AREA_WORDS: Record<AreaName, Phrases> = {
    Payments: new Phrases([
        'payment', 'payments', 'checkout', 'billing', 'pix', 'stripe',
        'asaas', 'subscription', 'subscriptions', 'pagamento', 'pagamentos'
    ]),
    Fintech: new Phrases([
        'fintech', 'banking', 'neobank', 'lending', 'financial services'
    ]),
    Crypto: new Phrases([
        'crypto*', 'blockchain', 'web3', 'stablecoin*', 'defi'
    ]),
    'E-commerce': new Phrases([
        'e-commerce', 'ecommerce', 'marketplace', 'shopify', 'storefront'
    ]),
    Edtech: new Phrases([
        'edtech', 'ed-tech', 'elearning', 'e-learning', 'online course',
        'online courses', 'students', 'cursos', 'alunos', 'ensino'
    ]),
    Healthcare: new Phrases([
        'healthcare', 'healthtech', 'medical', 'patient', 'patients',
        'clinic', 'clinics', 'clinical'
    ]),
    Automotive: new Phrases([
        'automotive', 'dealership', 'dealerships', 'vehicle', 'vehicles'
    ]),
    Integrations: new Phrases([
        'integration', 'integrations', 'third-party api', 'third-party apis',
        'webhook', 'webhooks', 'soap', 'erp', 'integrações'
    ]),
    Mobile: new Phrases([
        'mobile', 'ios', 'android', 'react native', 'app store'
    ]),
    'Developer tools': new Phrases([
        'developer tool', 'developer tools', 'developer platform',
        'developer experience', 'devtools', 'sdk', 'sdks'
    ]),
    AI: new Phrases([
        'llm', 'llms', 'ai agent', 'ai agents', 'machine learning',
        'generative ai', 'agentic'
    ]),
    Data: new Phrases([
        'etl', 'data pipeline', 'data pipelines', 'data warehouse',
        'analytics'
    ]),
    Infrastructure: new Phrases([
        'devops', 'sre', 'platform engineer*', 'infrastructure engineer*'
    ]),
    'Real time': new Phrases([
        'websocket', 'websockets', 'real-time', 'socket.io'
    ]),
    SaaS: new Phrases(['saas', 'b2b']),
    Messaging: new Phrases([
        'sms', 'twilio', 'notification', 'notifications',
        'transactional email'
    ]),
    Scheduling: new Phrases([
        'scheduling', 'appointment', 'appointments', 'booking', 'calendar'
    ]),
    Logistics: new Phrases([
        'logistics', 'shipping', 'freight', 'supply chain'
    ]),
    Security: new Phrases([
        'cybersecurity', 'cyber security', 'infosec', 'security engineer*',
        'security platform*', 'security product*'
    ])
};

export const AREAS = AREA_NAMES.map((name): [AreaName, Phrases] =>
    [name, AREA_WORDS[name]]);
