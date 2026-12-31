import { base, typed } from './eslint.base.js';

const CODE = ['cli.ts', 'apps/**/*.ts', 'core/**/*.ts', 'shared/**/*.ts'];

export default [
    { ignores: ['dist'] },
    ...base,
    typed(CODE, import.meta.dirname),
    {
        files: CODE,
        rules: {
            'no-restricted-imports': ['error', {
                patterns: [{
                    regex: '/(?:ai|job-sources|prompts)/'
                        + '(?!(?:commands/)?index\\.js$)',
                    message: 'Import it from the index.js of the folder.'
                }, {
                    regex: '^\\.\\./\\.\\./|^\\.\\./core/',
                    message: 'Use the alias: #core/, #shared/ or #apps/.'
                }, {
                    regex: '/ui/',
                    message: 'The server never imports the UI.'
                }]
            }]
        }
    },
    {
        files: ['shared/**/*.ts'],
        rules: {
            'no-restricted-imports': ['error', {
                patterns: [{
                    regex: '^[^.]|^\\.\\./\\.\\./',
                    message: 'The UI runs this too: only files of shared/.'
                }]
            }]
        }
    },
    {
        files: ['bin/launcher.cjs'],
        rules: { '@typescript-eslint/no-require-imports': 'off' }
    }
];
