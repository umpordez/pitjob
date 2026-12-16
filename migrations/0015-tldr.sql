-- What the company does and what the work is, in two sentences:
-- { company, work }. null until an AI reads the posting for it.
ALTER TABLE jobs ADD COLUMN tldr jsonb;
