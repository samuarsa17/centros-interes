-- Valida cada preferencia antes de guardarla: estudiante activo, oferta activa,
-- mismo año escolar y oferta autorizada para el grado del estudiante.
create or replace function public.validate_student_preference()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_grade text;
  v_student_year bigint;
  v_student_active boolean;
  v_offering_year bigint;
  v_offering_active boolean;
begin
  select grade, school_year_id, is_active
    into v_grade, v_student_year, v_student_active
  from public.students where id = new.student_id;

  if not found then raise exception 'El estudiante no existe.'; end if;
  if not v_student_active then raise exception 'El estudiante no está activo.'; end if;

  select school_year_id, is_active
    into v_offering_year, v_offering_active
  from public.center_offerings where id = new.offering_id;

  if not found then raise exception 'La oferta del Centro de Interés no existe.'; end if;
  if not v_offering_active then raise exception 'Este Centro de Interés no está disponible.'; end if;
  if v_offering_year <> v_student_year then
    raise exception 'El Centro de Interés no corresponde al año escolar del estudiante.';
  end if;

  if not exists (
    select 1 from public.offering_grades og
    where og.offering_id = new.offering_id and og.grade = v_grade
  ) then
    raise exception 'El Centro de Interés no está autorizado para el grado del estudiante.';
  end if;

  return new;
end;
$$;

create trigger check_student_preference
before insert or update on public.student_preferences
for each row execute function public.validate_student_preference();
