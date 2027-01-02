import '@/i18n';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './lib/query-client';
import { ConfirmProvider } from './hooks/use-confirm';
import App from './app';
import '@fontsource-variable/atkinson-hyperlegible-next';
import '@fontsource-variable/commit-mono';
import './index.css';

const root = document.getElementById('root');
if (!root) {
    throw new Error('index.html has no #root');
}

ReactDOM.createRoot(root).render(
    <React.StrictMode>
        <QueryClientProvider client={queryClient}>
            <ConfirmProvider>
                <App />
            </ConfirmProvider>
        </QueryClientProvider>
    </React.StrictMode>
);
