ALTER TABLE jobs
    ADD COLUMN duplicate_of uuid REFERENCES jobs (id) ON DELETE SET NULL;
CREATE INDEX jobs_duplicate_of_idx ON jobs (duplicate_of)
    WHERE duplicate_of IS NOT NULL;
