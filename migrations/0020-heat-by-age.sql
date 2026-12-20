-- How long a job has been up settles its level alone, and the points are
-- gone. With no heat, each job has it worked out again.
ALTER TABLE jobs DROP COLUMN heat_points;
UPDATE jobs SET heat = NULL, heat_why = '[]';
