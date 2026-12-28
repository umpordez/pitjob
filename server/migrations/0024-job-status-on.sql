ALTER TABLE jobs ADD COLUMN utc_status_on timestamptz NOT NULL DEFAULT now();

UPDATE jobs SET utc_status_on = coalesce(
    (
        SELECT max(history.utc_created_on) FROM history
        WHERE history.job_id = jobs.id AND history.kind = 'status'
    ),
    CASE WHEN status = 'applied' THEN applied_on::timestamptz END,
    utc_created_on
);
