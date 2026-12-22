-- Applying no longer sets a day to write to the company again: the
-- date is a reminder the person asks for. The ones the app had set by
-- itself, a week after applying, go.
UPDATE jobs SET follow_up_on = NULL WHERE follow_up_on = applied_on + 7;
