import { base, typed } from '../../server/eslint.base.js';

export default [
    ...base,
    typed(['src/**/*.{ts,tsx}'], import.meta.dirname),
    {
        files: ['**/*.{ts,tsx}'],
        rules: {
            '@stylistic/max-len': ['error', {
                code: 100,
                ignorePattern: "className=|class=|`|'[^']{40,}'"
            }],
            'no-restricted-imports': ['error', {
                patterns: [{
                    regex: '/server/',
                    message: 'The UI never imports the server, only shared/.'
                }]
            }]
        }
    },
    {
        files: ['src/components/ui/**/*.{ts,tsx}'],
        rules: {
            '@stylistic/indent': 'off',
            '@stylistic/max-len': 'off'
        }
    }
];
