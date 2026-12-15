-- The kinds of business a posting is about: payments, edtech...
ALTER TABLE jobs ADD COLUMN areas jsonb NOT NULL DEFAULT '[]';
-- 0 to 100, how much the posting looks like the profile, without an
-- AI. Orders what the AI has not read yet.
ALTER TABLE jobs ADD COLUMN match integer;
-- What the posting requires, in its words, and whether they have it:
-- [{ "text": "...", "has": "yes" }]
ALTER TABLE jobs ADD COLUMN requirements jsonb NOT NULL DEFAULT '[]';
-- What the posting asks of whoever applies: an address, a word to
-- include, a question to answer.
ALTER TABLE jobs ADD COLUMN how_to_apply text NOT NULL DEFAULT '';
CREATE INDEX jobs_areas_idx ON jobs USING gin (areas);

-- Things done, by area, for the letters to pick from:
-- [{ "area": "Payments", "title": "...", "text": "..." }]
ALTER TABLE profile ADD COLUMN cases jsonb NOT NULL DEFAULT '[]';

-- The areas are new: every job is read again.
UPDATE jobs SET utc_facts_on = NULL;
