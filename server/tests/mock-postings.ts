import type { Readable } from '#shared/parser/facts.js';
import type { Known } from '#shared/scoring/match.js';

export const ANA: Known = {
    skills: ['Node.js', 'TypeScript', 'React', 'PostgreSQL', 'AWS'],
    areas: ['Payments', 'Healthcare'],
    titles: ['Senior Backend Engineer', 'Full Stack Developer'],
    regions: ['brazil', 'latam', 'americas', 'worldwide'],
    country: 'BR',
    avoid: ['Java', 'PHP'],
    remote: true
};

export type Band = 'great' | 'fair' | 'poor';

export const BANDS: Record<Band, [min: number, max: number]> = {
    great: [80, 100], fair: [45, 79], poor: [0, 44]
};

interface MockPosting extends Readable {
    why: string;
    band: Band;
}

const posting = (
    band: Band, why: string, title: string, location: string,
    description: string
): MockPosting =>
    ({ band, why, title, location, description, company: 'Northwind' });

export const MOCK_POSTINGS: MockPosting[] = [
    posting('great', 'everything fits', 'Senior Backend Engineer',
        'Remote, LATAM',
        'Payments platform. Node.js, TypeScript and PostgreSQL on AWS.'),
    posting('great', 'the country is named', 'Full-Stack Developer',
        'Remote, Brazil', 'Clinics use our app. React, Node.js, TypeScript.'),
    posting('great', 'open to anywhere', 'Fullstack Developer',
        'Remote, Anywhere', 'Billing tools with React, TypeScript, AWS.'),
    posting('great', 'in Portuguese', 'Senior Backend Engineer',
        'São Paulo, Remoto',
        'Pagamentos com Node.js, TypeScript e PostgreSQL. Contrato PJ.'),
    posting('great', 'an avoided skill beside a known one',
        'Senior Backend Engineer', 'Remote, LATAM',
        'Payments. Node.js, TypeScript, PostgreSQL, AWS and some Java.'),
    posting('fair', 'the place is not said', 'Senior Backend Engineer',
        'Remote', 'Logistics platform. Node.js and Python on AWS.'),
    posting('fair', 'the stack is not said', 'Senior Backend Engineer',
        'Remote, LATAM', 'A great team builds a great product.'),
    posting('fair', 'half of the stack', 'Senior Backend Engineer',
        'Remote, LATAM',
        'Logistics. TypeScript, PostgreSQL, Python, Kafka and Redis.'),
    posting('fair', 'a neighbor country', 'Senior Backend Engineer',
        'Remote, Colombia', 'Node.js, TypeScript, Python and Kafka.'),
    posting('fair', 'the right stack at the wrong office',
        'Senior Backend Engineer', 'São Paulo, Brazil, On-site',
        'Payments. Node.js, TypeScript and PostgreSQL.'),
    posting('poor', 'only an avoided stack', 'Senior Java Engineer',
        'Remote, LATAM', 'Java, Kotlin, Kafka and Kubernetes.'),
    posting('poor', 'another country and another stack', 'Python Developer',
        'Germany, Remote', 'Python, Django and Redis.'),
    posting('poor', 'a junior job in another stack', 'Junior PHP Developer',
        'Remote', 'PHP, Laravel and MySQL for an online store marketplace.'),
    posting('poor', 'an office in another country', 'Senior iOS Engineer',
        'London, United Kingdom, Hybrid', 'Swift and iOS.'),
    posting('poor', 'another trade', 'Sales Manager', 'United States',
        'Sell our analytics product to enterprise clients.')
];
