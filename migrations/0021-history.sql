CREATE TABLE history (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    job_id uuid NOT NULL REFERENCES jobs ON DELETE CASCADE,
    kind text NOT NULL,
    detail jsonb NOT NULL DEFAULT '{}',
    utc_created_on timestamptz NOT NULL DEFAULT now(),
    utc_updated_on timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX history_when_idx ON history (utc_created_on DESC);
CREATE INDEX history_job_idx ON history (job_id, utc_created_on DESC);
