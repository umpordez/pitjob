ALTER TABLE jobs ADD COLUMN apply_by date;

UPDATE jobs SET utc_facts_on = NULL;
