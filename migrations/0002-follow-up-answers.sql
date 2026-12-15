-- What stops this person from being hired, apart from the score:
-- "US work authorization required", "hybrid in Berlin".
ALTER TABLE jobs ADD COLUMN blockers jsonb NOT NULL DEFAULT '[]';

-- When to write to the company again.
ALTER TABLE jobs ADD COLUMN follow_up_on date;

CREATE INDEX jobs_follow_up_idx ON jobs (follow_up_on);

-- Answers to what application forms keep asking, to reuse.
CREATE TABLE answers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    question text NOT NULL,
    answer text NOT NULL,
    utc_created_on timestamptz NOT NULL DEFAULT now(),
    utc_updated_on timestamptz NOT NULL DEFAULT now()
);

-- Whether they can be hired from where they live, apart from how well
-- the job fits: yes, unclear, no. And remote, hybrid, onsite, unclear.
ALTER TABLE jobs ADD COLUMN eligible text;
ALTER TABLE jobs ADD COLUMN remote text;
