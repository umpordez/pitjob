import tseslint from 'typescript-eslint';
import stylistic from '@stylistic/eslint-plugin';

const noComments = {
    rules: {
        'no-comments': {
            meta: {
                type: 'suggestion',
                schema: [],
                messages: {
                    found: 'No comments. Say it in the code or in '
                        + 'the commit.'
                }
            },
            create(context) {
                const kept = new RegExp('eslint-|@ts-(expect-error'
                    + '|ignore|nocheck)|^/\\s*<|@type\\s*\\{'
                    + '|^\\s*global\\s');
                return {
                    Program() {
                        const all = context.sourceCode.getAllComments();
                        for (const c of all) {
                            if (c.type === 'Shebang' || kept.test(c.value)) {
                                continue;
                            }
                            context.report({
                                loc: c.loc, messageId: 'found'
                            });
                        }
                    }
                };
            }
        },
        'no-dashes': {
            meta: {
                type: 'suggestion',
                schema: [],
                messages: {
                    found: 'No em dash or en dash. Say it with a comma, '
                        + 'a colon or a new sentence.'
                }
            },
            create(context) {
                return {
                    Program() {
                        const { sourceCode } = context;
                        const dashes = /[\u2014\u2013]/g;
                        for (const dash of sourceCode.text.matchAll(dashes)) {
                            context.report({
                                loc: sourceCode.getLocFromIndex(dash.index),
                                messageId: 'found'
                            });
                        }
                    }
                };
            }
        }
    }
};

export const base = [
    ...tseslint.configs.recommended,
    {
        files: ['**/*.{ts,tsx,js,cjs,mjs}'],
        plugins: { local: noComments },
        rules: {
            'local/no-comments': 'error',
            'local/no-dashes': 'error'
        }
    },
    {
        files: ['**/*.{ts,tsx}'],
        plugins: { '@stylistic': stylistic },
        rules: {
            '@stylistic/indent': ['error', 4],
            '@stylistic/semi': ['error', 'always'],
            '@stylistic/max-len': ['error', {
                code: 80, ignoreStrings: true, ignoreTemplateLiterals: true
            }],
            '@typescript-eslint/no-unused-vars': ['error', {
                argsIgnorePattern: '^_',
                varsIgnorePattern: '^_'
            }],
            curly: ['error', 'all'],
            eqeqeq: ['error', 'always'],
            'no-empty': 'error',
            '@typescript-eslint/no-non-null-assertion': 'error',
            '@typescript-eslint/consistent-type-imports': ['error', {
                fixStyle: 'inline-type-imports'
            }]
        }
    }
];

export const typed = (files, folder) => ({
    files,
    languageOptions: {
        parserOptions: { project: './tsconfig.json', tsconfigRootDir: folder }
    },
    rules: {
        '@typescript-eslint/no-floating-promises': 'error',
        '@typescript-eslint/no-misused-promises': 'error',
        '@typescript-eslint/switch-exhaustiveness-check': ['error', {
            considerDefaultExhaustiveForUnions: true
        }]
    }
});
