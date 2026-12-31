UPDATE jobs SET utc_link_checked_on = NULL
WHERE posted_on IS NULL AND utc_closed_on IS NULL;
