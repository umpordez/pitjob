ALTER TABLE jobs DROP COLUMN heat_points;
UPDATE jobs SET heat = NULL, heat_why = '[]';
