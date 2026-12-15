-- The earliest date a site gave for the job: a renewed ad moves
-- posted_on forward, this one stays.
ALTER TABLE jobs ADD COLUMN first_posted_on date;
-- The first read of the board that did not have it. Closed only when a
-- later one does not have it either.
ALTER TABLE jobs ADD COLUMN utc_missing_on timestamptz;
-- The site itself marks it as a talent pool, not an opening.
ALTER TABLE jobs ADD COLUMN pool boolean NOT NULL DEFAULT false;
UPDATE jobs SET first_posted_on = posted_on;
