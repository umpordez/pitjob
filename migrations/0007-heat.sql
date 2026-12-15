-- Whether a posting is worth the time today: hot, warm, cold, ghost.
ALTER TABLE jobs ADD COLUMN heat text;
-- Orders by it: more is hotter.
ALTER TABLE jobs ADD COLUMN heat_points integer;
-- Why, for people, the strongest reason first.
ALTER TABLE jobs ADD COLUMN heat_why jsonb NOT NULL DEFAULT '[]';
-- The last time a search saw it. The first is utc_created_on.
ALTER TABLE jobs ADD COLUMN utc_last_seen_on timestamptz;
-- Times it came back as new, or its date moved forward.
ALTER TABLE jobs ADD COLUMN reposts integer NOT NULL DEFAULT 0;
-- When it was no longer on the company's own board.
ALTER TABLE jobs ADD COLUMN utc_closed_on timestamptz;
UPDATE jobs SET utc_last_seen_on = utc_created_on;
