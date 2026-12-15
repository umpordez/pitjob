-- One row: who is looking and for what.
CREATE TABLE profile (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL DEFAULT '',
    headline text NOT NULL DEFAULT '',
    location text NOT NULL DEFAULT '',
    resume text NOT NULL DEFAULT '',
    wants text NOT NULL DEFAULT '',
    avoid text NOT NULL DEFAULT '',
    voice text NOT NULL DEFAULT '',
    titles jsonb NOT NULL DEFAULT '[]',
    skills jsonb NOT NULL DEFAULT '[]',
    terms jsonb NOT NULL DEFAULT '[]',
    utc_created_on timestamptz NOT NULL DEFAULT now(),
    utc_updated_on timestamptz NOT NULL DEFAULT now()
);

-- One row: which AI, its keys, where to look.
CREATE TABLE settings (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    provider text NOT NULL DEFAULT 'none',
    anthropic_key text NOT NULL DEFAULT '',
    deepseek_key text NOT NULL DEFAULT '',
    model text NOT NULL DEFAULT '',
    deepseek_scores boolean NOT NULL DEFAULT false,
    sources jsonb NOT NULL DEFAULT '[]',
    boards text NOT NULL DEFAULT '',
    auto_hours integer NOT NULL DEFAULT 0,
    utc_created_on timestamptz NOT NULL DEFAULT now(),
    utc_updated_on timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE jobs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    source text NOT NULL,
    external_id text NOT NULL,
    url text NOT NULL DEFAULT '',
    title text NOT NULL,
    company text NOT NULL DEFAULT '',
    location text NOT NULL DEFAULT '',
    salary text NOT NULL DEFAULT '',
    description text NOT NULL DEFAULT '',
    posted_on date,
    status text NOT NULL DEFAULT 'new',
    favorite boolean NOT NULL DEFAULT false,
    tags jsonb NOT NULL DEFAULT '[]',
    notes text NOT NULL DEFAULT '',
    applied_on date,
    score integer,
    verdict text,
    summary text NOT NULL DEFAULT '',
    pros jsonb NOT NULL DEFAULT '[]',
    cons jsonb NOT NULL DEFAULT '[]',
    utc_scored_on timestamptz,
    utc_created_on timestamptz NOT NULL DEFAULT now(),
    utc_updated_on timestamptz NOT NULL DEFAULT now(),
    UNIQUE (source, external_id)
);

CREATE INDEX jobs_status_idx ON jobs (status);
CREATE INDEX jobs_score_idx ON jobs (score DESC NULLS LAST);
CREATE INDEX jobs_url_idx ON jobs (url);

-- Each run of the search, with what it wrote while it worked.
CREATE TABLE hunts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    status text NOT NULL DEFAULT 'running',
    found integer NOT NULL DEFAULT 0,
    created integer NOT NULL DEFAULT 0,
    scored integer NOT NULL DEFAULT 0,
    sources jsonb NOT NULL DEFAULT '[]',
    log jsonb NOT NULL DEFAULT '[]',
    error text NOT NULL DEFAULT '',
    utc_finished_on timestamptz,
    utc_created_on timestamptz NOT NULL DEFAULT now(),
    utc_updated_on timestamptz NOT NULL DEFAULT now()
);
