import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const web = import.meta.dirname;

export default defineConfig({
    root: web,
    plugins: [react(), tailwindcss()],
    resolve: {
        alias: {
            '@shared': path.resolve(web, '../shared'),
            '@': path.resolve(web, 'src')
        }
    },
    // shared/ lives outside of web/.
    server: { fs: { allow: ['..'] } },
    build: { outDir: '../dist/web', emptyOutDir: true }
});
