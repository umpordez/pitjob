export const ERROR_CODES = [
    'invalid',
    'notFound',
    'forbidden',
    'internal',
    'noProfile',
    'noAi',
    'aiFailed',
    'busy',
    'unreachable',
    'noText',
    'notReply',
    'linkedIn',
    'hunterDown'
] as const;

export type ErrorCode = typeof ERROR_CODES[number];
