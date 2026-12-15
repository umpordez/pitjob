-- The key of the search service (Tavily), for the AIs with no web
-- search of their own.
ALTER TABLE settings ADD COLUMN search_key text NOT NULL DEFAULT '';
