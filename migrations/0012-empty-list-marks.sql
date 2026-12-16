-- Menus and lists of icons were saved as list marks with nothing on them.
update jobs
set description = trim(both E'\n' from regexp_replace(
    regexp_replace(description, '^-[ ]*$', '', 'gn'),
    E'\n{3,}', E'\n\n', 'g'
))
where description ~ '(^|\n)-[ ]*(\n|$)';
