-- When a job got to the status it is in, for "how long has it been
-- waiting here". What is there already takes its last move from the
-- history, the day it was sent, or the day it came in.
ALTER TABLE jobs ADD COLUMN utc_status_on timestamptz NOT NULL DEFAULT now();

UPDATE jobs SET utc_status_on = coalesce(
    (
        SELECT max(history.utc_created_on) FROM history
        WHERE history.job_id = jobs.id AND history.kind = 'status'
    ),
    CASE WHEN status = 'applied' THEN applied_on::timestamptz END,
    utc_created_on
);
