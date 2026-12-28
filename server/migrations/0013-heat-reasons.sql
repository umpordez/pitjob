UPDATE jobs SET heat = NULL, heat_points = NULL, heat_why = '[]';

UPDATE jobs SET score = greatest(
    CASE verdict WHEN 'go' THEN 78 ELSE 55 END, score - 3
)
WHERE verdict IN ('go', 'maybe') AND salary !~ '[0-9]';
