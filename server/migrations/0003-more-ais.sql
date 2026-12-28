ALTER TABLE settings ADD COLUMN openai_key text NOT NULL DEFAULT '';
ALTER TABLE settings ADD COLUMN gemini_key text NOT NULL DEFAULT '';
ALTER TABLE settings ADD COLUMN custom_key text NOT NULL DEFAULT '';
ALTER TABLE settings ADD COLUMN custom_url text NOT NULL DEFAULT '';
