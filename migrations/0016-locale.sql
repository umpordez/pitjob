-- The language the app is used in, for what the AI writes about a job.
-- The browser says it: see useSyncLocale.
ALTER TABLE settings ADD COLUMN locale text NOT NULL DEFAULT 'en';
