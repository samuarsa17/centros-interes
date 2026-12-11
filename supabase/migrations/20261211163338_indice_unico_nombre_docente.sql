-- Índice único: no puede haber dos docentes con el mismo nombre,
-- sin importar mayúsculas ni espacios de más (las tildes las sigue revisando la aplicación).
create unique index teachers_nombre_unico
  on public.teachers (lower(regexp_replace(btrim(full_name), '\s+', ' ', 'g')));
