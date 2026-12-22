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
        }
    }
};

export default [
    { ignores: ['dist'] },
    ...tseslint.configs.recommended,
    {
        files: ['**/*.{ts,tsx,js,cjs,mjs}'],
        plugins: { local: noComments },
        rules: { 'local/no-comments': 'error' }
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
            curly: ['error', 'all']
        }
    },
    {
        files: ['web/**/*.{ts,tsx}'],
        rules: {
            '@stylistic/max-len': ['error', {
                code: 100,
                ignorePattern: "className=|class=|`|'[^']{40,}'"
            }]
        }
    },
    {
        files: ['web/src/components/ui/**/*.{ts,tsx}'],
        rules: {
            '@stylistic/indent': 'off',
            '@stylistic/max-len': 'off'
        }
    }
];
