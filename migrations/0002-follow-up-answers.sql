ALTER TABLE jobs ADD COLUMN blockers jsonb NOT NULL DEFAULT '[]';

ALTER TABLE jobs ADD COLUMN follow_up_on date;

CREATE INDEX jobs_follow_up_idx ON jobs (follow_up_on);

CREATE TABLE answers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    question text NOT NULL,
    answer text NOT NULL,
    utc_created_on timestamptz NOT NULL DEFAULT now(),
    utc_updated_on timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE jobs ADD COLUMN eligible text;
ALTER TABLE jobs ADD COLUMN remote text;
