ALTER TABLE jobs ADD COLUMN board text NOT NULL DEFAULT '';
ALTER TABLE jobs ADD COLUMN utc_board_on timestamptz;
