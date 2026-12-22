-- The site a job site says its link leads to, as it names it:
-- "linkedin", "whatjobs-br". '' when the link stays on the site.
ALTER TABLE jobs ADD COLUMN via text NOT NULL DEFAULT '';
