ALTER TABLE jobs ADD COLUMN areas jsonb NOT NULL DEFAULT '[]';
ALTER TABLE jobs ADD COLUMN match integer;
ALTER TABLE jobs ADD COLUMN requirements jsonb NOT NULL DEFAULT '[]';
ALTER TABLE jobs ADD COLUMN how_to_apply text NOT NULL DEFAULT '';
CREATE INDEX jobs_areas_idx ON jobs USING gin (areas);

ALTER TABLE profile ADD COLUMN cases jsonb NOT NULL DEFAULT '[]';

UPDATE jobs SET utc_facts_on = NULL;
