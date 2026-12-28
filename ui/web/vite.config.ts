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
            '@shared': path.resolve(web, '../../server/shared'),
            '@': path.resolve(web, 'src')
        }
    },
    server: { fs: { allow: ['../..'] } },
    build: { outDir: '../../server/dist/web', emptyOutDir: true }
});
