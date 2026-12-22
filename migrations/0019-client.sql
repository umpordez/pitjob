ALTER TABLE jobs ADD COLUMN client jsonb;
ALTER TABLE jobs ADD COLUMN angles jsonb NOT NULL DEFAULT '[]';
ALTER TABLE jobs ADD COLUMN utc_researched_on timestamptz;
