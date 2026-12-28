UPDATE jobs SET practice = jsonb_set(practice, '{pack}', jsonb_build_object(
    'kind', 'sayk',
    'version', 2,
    'id', practice #> '{pack,job,id}',
    'title', practice #> '{pack,job,title}',
    'made_on', practice #> '{pack,made_on}',
    'interviews', jsonb_build_array(
        (practice #> '{pack,job}') || jsonb_build_object(
            'stages', practice #> '{pack,stages}',
            'questions', practice #> '{pack,questions}',
            'ask', practice #> '{pack,ask}',
            'press', practice #> '{pack,press}',
            'words', (
                SELECT coalesce(jsonb_agg(jsonb_build_object(
                    'text', rtrim(left(term, 60)),
                    'meaning', '',
                    'example', '',
                    'sayLike', ''
                ) ORDER BY place), '[]')
                FROM jsonb_array_elements_text(practice #> '{pack,terms}')
                    WITH ORDINALITY AS terms (term, place)
            ),
            'phrases', practice #> '{pack,phrases}'
        )
    )
))
WHERE practice #>> '{pack,kind}' = 'sayk-pack';
