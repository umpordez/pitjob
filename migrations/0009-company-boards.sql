-- The company's own board, "ashby:acme", when the site that brought the
-- job says it.
ALTER TABLE jobs ADD COLUMN board text NOT NULL DEFAULT '';
-- When the board of the company was looked for, found or not: once is
-- enough, and one taken out of Settings stays out.
ALTER TABLE jobs ADD COLUMN utc_board_on timestamptz;
