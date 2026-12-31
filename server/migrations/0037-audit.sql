ALTER TABLE settings ADD COLUMN dev_mode boolean NOT NULL DEFAULT false;

CREATE TABLE audit (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    kind text NOT NULL,
    source text NOT NULL,
    title text NOT NULL,
    model text NOT NULL DEFAULT '',
    status integer,
    error text NOT NULL DEFAULT '',
    request text NOT NULL DEFAULT '',
    response text NOT NULL DEFAULT '',
    tokens_in integer,
    tokens_out integer,
    duration_ms integer NOT NULL,
    utc_created_on timestamptz NOT NULL DEFAULT now(),
    utc_updated_on timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX audit_kind_idx ON audit (kind, utc_created_on DESC);
CREATE INDEX audit_created_idx ON audit (utc_created_on DESC);
