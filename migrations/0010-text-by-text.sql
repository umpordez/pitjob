-- Each text of an application is written on its own. The note to the
-- company is the cover letter, and the facts that were missing are only
-- shown when a text is written.
UPDATE jobs SET kit = jsonb_strip_nulls(
    kit - 'note' - 'missing' || jsonb_build_object('cover', kit->'note')
) WHERE kit IS NOT NULL;
