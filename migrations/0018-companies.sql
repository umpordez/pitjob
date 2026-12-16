-- Who is behind each board, read once from its page: the API of some
-- boards has no name, and none has the site.
CREATE TABLE board_companies (
    -- "ashby:acme"
    board text PRIMARY KEY,
    name text NOT NULL,
    site text NOT NULL,
    utc_created_on timestamptz NOT NULL DEFAULT now()
);
-- What the AI found on the web about a company.
CREATE TABLE companies (
    -- Its site, "acme.com", or its name when that is not known.
    key text PRIMARY KEY,
    about jsonb NOT NULL,
    utc_created_on timestamptz NOT NULL DEFAULT now(),
    utc_updated_on timestamptz NOT NULL DEFAULT now()
);
-- The company's own site, '' when not known.
ALTER TABLE jobs ADD COLUMN company_site text NOT NULL DEFAULT '';
-- When it was looked for outside the posting, found or not.
ALTER TABLE jobs ADD COLUMN utc_company_on timestamptz;
