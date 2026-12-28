CREATE TABLE board_companies (
    board text PRIMARY KEY,
    name text NOT NULL,
    site text NOT NULL,
    utc_created_on timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE companies (
    key text PRIMARY KEY,
    about jsonb NOT NULL,
    utc_created_on timestamptz NOT NULL DEFAULT now(),
    utc_updated_on timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE jobs ADD COLUMN company_site text NOT NULL DEFAULT '';
ALTER TABLE jobs ADD COLUMN utc_company_on timestamptz;
