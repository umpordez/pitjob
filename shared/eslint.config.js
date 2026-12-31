import { base, typed } from '../server/eslint.base.js';

const CODE = ['**/*.ts'];

export default [
    ...base,
    typed(CODE, import.meta.dirname),
    {
        files: CODE,
        rules: {
            'no-restricted-imports': ['error', {
                patterns: [{
                    regex: '^[^.]|/(?:server|ui)/',
                    message: 'The UI runs this too: only files of shared/.'
                }]
            }]
        }
    }
];
