-- What a posting says, read when it comes in: the list filters by it.
ALTER TABLE jobs ADD COLUMN skills jsonb NOT NULL DEFAULT '[]';
ALTER TABLE jobs ADD COLUMN regions jsonb NOT NULL DEFAULT '[]';
ALTER TABLE jobs ADD COLUMN seniority text NOT NULL DEFAULT '';
ALTER TABLE jobs ADD COLUMN contract text NOT NULL DEFAULT '';
-- 'agency' when who posts is not who the work is for.
ALTER TABLE jobs ADD COLUMN hirer text NOT NULL DEFAULT '';
-- null until the facts above were read from the text.
ALTER TABLE jobs ADD COLUMN utc_facts_on timestamptz;

CREATE INDEX jobs_skills_idx ON jobs USING gin (skills);
CREATE INDEX jobs_regions_idx ON jobs USING gin (regions);

-- The texts to paste into this job's application form, written once
-- and kept: { note, about, why, experience, pitch, missing }.
ALTER TABLE jobs ADD COLUMN kit jsonb;
