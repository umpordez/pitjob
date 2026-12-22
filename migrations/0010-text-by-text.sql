UPDATE jobs SET kit = jsonb_strip_nulls(
    kit - 'note' - 'missing' || jsonb_build_object('cover', kit->'note')
) WHERE kit IS NOT NULL;
