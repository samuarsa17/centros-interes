-- Permite ofrecer el mismo Centro de Interés en un año con docentes distintos
-- (por ejemplo, Danzarte con la docente de preescolar y con la de 1°).
alter table public.center_offerings
  drop constraint center_offerings_school_year_id_center_id_key;

alter table public.center_offerings
  add constraint center_offerings_year_center_teacher_key
  unique (school_year_id, center_id, teacher_id);
