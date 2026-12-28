UPDATE jobs SET score = greatest(
    CASE verdict WHEN 'go' THEN 78 ELSE 55 END, score - 4
)
WHERE verdict IN ('go', 'maybe') AND hirer = 'agency';
