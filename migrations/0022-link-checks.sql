-- When the link of a posting was last opened by the app, to see if it
-- still leads there: a job found on the web has no site that says when
-- it closes.
ALTER TABLE jobs ADD COLUMN utc_link_checked_on timestamptz;
