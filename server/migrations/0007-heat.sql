ALTER TABLE jobs ADD COLUMN heat text;
ALTER TABLE jobs ADD COLUMN heat_points integer;
ALTER TABLE jobs ADD COLUMN heat_why jsonb NOT NULL DEFAULT '[]';
ALTER TABLE jobs ADD COLUMN utc_last_seen_on timestamptz;
ALTER TABLE jobs ADD COLUMN reposts integer NOT NULL DEFAULT 0;
ALTER TABLE jobs ADD COLUMN utc_closed_on timestamptz;
UPDATE jobs SET utc_last_seen_on = utc_created_on;
