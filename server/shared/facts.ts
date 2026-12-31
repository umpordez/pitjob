export const SENIORITIES = [
    'junior', 'mid', 'senior', 'staff', 'lead'
] as const;

export type Seniority = typeof SENIORITIES[number];

export const CONTRACTS = ['contractor', 'employee'] as const;

export type Contract = typeof CONTRACTS[number];

export const HIRERS = ['company', 'agency'] as const;

export type Hirer = typeof HIRERS[number];

export const REGIONS = [
    'brazil', 'latam', 'americas', 'worldwide', 'us', 'canada', 'europe',
    'asia'
] as const;

export type Region = typeof REGIONS[number];

export const LATIN_COUNTRIES = [
    'mexico', 'colombia', 'argentina', 'chile', 'peru', 'uruguay',
    'paraguay', 'ecuador', 'costa rica', 'panama', 'bolivia', 'venezuela',
    'guatemala'
];

export const AREA_NAMES = [
    'Payments', 'Fintech', 'Crypto', 'E-commerce',
    'Edtech', 'Healthcare', 'Automotive', 'Integrations',
    'Mobile', 'Developer tools', 'AI', 'Data',
    'Infrastructure', 'Real time', 'SaaS', 'Messaging',
    'Scheduling', 'Logistics', 'Security'
] as const;

export type AreaName = typeof AREA_NAMES[number];
