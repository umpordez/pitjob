ALTER TABLE jobs ADD COLUMN skills jsonb NOT NULL DEFAULT '[]';
ALTER TABLE jobs ADD COLUMN regions jsonb NOT NULL DEFAULT '[]';
ALTER TABLE jobs ADD COLUMN seniority text NOT NULL DEFAULT '';
ALTER TABLE jobs ADD COLUMN contract text NOT NULL DEFAULT '';
ALTER TABLE jobs ADD COLUMN hirer text NOT NULL DEFAULT '';
ALTER TABLE jobs ADD COLUMN utc_facts_on timestamptz;

CREATE INDEX jobs_skills_idx ON jobs USING gin (skills);
CREATE INDEX jobs_regions_idx ON jobs USING gin (regions);

ALTER TABLE jobs ADD COLUMN kit jsonb;
