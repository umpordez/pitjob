-- Who the work is for, when an agency or a job site posts for another:
-- {"name", "site", "how": "said" or "found", "why"}.
ALTER TABLE jobs ADD COLUMN client jsonb;
-- What this person has in common with the company, to write about.
ALTER TABLE jobs ADD COLUMN angles jsonb NOT NULL DEFAULT '[]';
-- When the company behind this posting was looked up on the web.
ALTER TABLE jobs ADD COLUMN utc_researched_on timestamptz;
