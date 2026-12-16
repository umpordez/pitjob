-- The reasons are codes now, that the web app writes in the language of
-- the person: [{ "code": "posted_days_ago", "count": 2 }]. With no heat,
-- each job has it worked out again.
UPDATE jobs SET heat = NULL, heat_points = NULL, heat_why = '[]';

-- A posting that does not say what it pays scores a little less than
-- its equal that does, without leaving its pile: see server/scoring.ts.
UPDATE jobs SET score = greatest(
    CASE verdict WHEN 'go' THEN 78 ELSE 55 END, score - 3
)
WHERE verdict IN ('go', 'maybe') AND salary !~ '[0-9]';
