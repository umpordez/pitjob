ALTER TABLE jobs ADD COLUMN first_posted_on date;
ALTER TABLE jobs ADD COLUMN utc_missing_on timestamptz;
ALTER TABLE jobs ADD COLUMN pool boolean NOT NULL DEFAULT false;
UPDATE jobs SET first_posted_on = posted_on;
