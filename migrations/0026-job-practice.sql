-- The interview of a job, made to be practiced out loud in SayK, and
-- how that practice went: {"pack": {...}, "report": {...} or null}.
-- The shapes are in shared/practice.ts. null until a pack is made.
ALTER TABLE jobs ADD COLUMN practice jsonb;

-- `history` gets two kinds with it, both with an empty `detail`:
--   'practice': a pack was made    'practiced': an export was read
