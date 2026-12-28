import { defineConfig } from 'vite';

const NOT_INSIDE = [
    'vite', 'pg-native', 'better-sqlite3', 'mariadb/callback', 'mysql',
    'mysql2', 'oracledb', 'pg-query-stream', 'sqlite3', 'tedious'
];

export default defineConfig({
    ssr: { noExternal: true },
    build: {
        ssr: 'cli.ts',
        target: 'node22',
        license: { fileName: 'licenses.txt' },
        rolldownOptions: {
            external: NOT_INSIDE,
            output: { codeSplitting: false }
        }
    }
});
