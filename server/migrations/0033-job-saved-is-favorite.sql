UPDATE jobs SET status = 'new', favorite = true WHERE status = 'saved';

UPDATE history SET kind = 'favorite', detail = '{"on": true}'
WHERE kind = 'status' AND detail->>'to' = 'saved';

UPDATE history SET kind = 'favorite', detail = '{"on": false}'
WHERE kind = 'status' AND detail->>'from' = 'saved'
    AND detail->>'to' = 'new';

UPDATE history SET detail = jsonb_set(detail, '{from}', '"new"')
WHERE kind = 'status' AND detail->>'from' = 'saved';
