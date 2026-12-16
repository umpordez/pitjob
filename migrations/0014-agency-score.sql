-- A job with the company itself goes before its equal with a staffing
-- firm, without leaving its pile: see server/scoring.ts.
UPDATE jobs SET score = greatest(
    CASE verdict WHEN 'go' THEN 78 ELSE 55 END, score - 4
)
WHERE verdict IN ('go', 'maybe') AND hirer = 'agency';
