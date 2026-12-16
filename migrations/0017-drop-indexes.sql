-- None was worth its upkeep: nothing looks a job up by its url, and the
-- whole table without the descriptions is a few MB, so PostgreSQL reads
-- it in a millisecond and leaves these alone.
DROP INDEX jobs_url_idx;
DROP INDEX jobs_score_idx;
DROP INDEX jobs_skills_idx;
DROP INDEX jobs_regions_idx;
DROP INDEX jobs_areas_idx;
