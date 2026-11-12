-- Políticas de seguridad (RLS)
-- Sin sesión: ningún acceso. Estudiante: su fila, su oferta (sin docente ni cupo) y sus preferencias
-- con la inscripción abierta; no ve asignaciones. Coordinación: todo, solo con verificación en dos pasos (aal2).

-- Parte 1: funciones auxiliares
create function public.es_coordinacion() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'rol', '') = 'coordinacion'
     and coalesce(auth.jwt() ->> 'aal', '') = 'aal2';
$$;

create function public.es_estudiante() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'rol', '') = 'estudiante';
$$;

create function public.mi_estudiante_id() returns bigint
language sql stable set search_path = '' as $$
  select id from public.students
  where auth_user_id = (select auth.uid()) and is_active;
$$;

create function public.puedo_inscribirme() returns boolean
language sql stable set search_path = '' as $$
  select public.es_estudiante() and exists (
    select 1 from public.students s
    join public.school_years y on y.id = s.school_year_id
    where s.auth_user_id = (select auth.uid())
      and s.is_active
      and s.grade not in ('PREJARDIN', 'JARDIN', 'TRANSICION')
      and now() >= y.enrollment_opens_at
      and now() <  y.enrollment_closes_at
  );
$$;

revoke execute on function public.es_coordinacion(), public.es_estudiante(),
  public.mi_estudiante_id(), public.puedo_inscribirme() from public, anon;
grant execute on function public.es_coordinacion(), public.es_estudiante(),
  public.mi_estudiante_id(), public.puedo_inscribirme() to authenticated;

-- Parte 2: oferta para el estudiante (sin docente ni cupo)
create function public.mi_oferta()
returns table (offering_id bigint, nombre text, linea_formacion text, eje text)
language sql stable security definer set search_path = '' as $$
  select co.id, ic.name, ic.training_line, ic.interest_axis
  from public.students s
  join public.center_offerings co on co.school_year_id = s.school_year_id and co.is_active
  join public.offering_grades og on og.offering_id = co.id and og.grade = s.grade
  join public.interest_centers ic on ic.id = co.center_id
  where s.auth_user_id = (select auth.uid()) and s.is_active
  order by ic.name;
$$;
revoke execute on function public.mi_oferta() from public, anon;
grant execute on function public.mi_oferta() to authenticated;

-- Parte 3: sin acceso para usuarios sin sesión
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

-- Parte 4: políticas
create policy "Usuarios con sesión ven los años escolares" on public.school_years
  for select to authenticated using (true);
create policy "Coordinación administra los años escolares" on public.school_years
  for all to authenticated
  using ((select public.es_coordinacion())) with check ((select public.es_coordinacion()));

create policy "Solo coordinación" on public.teachers
  for all to authenticated
  using ((select public.es_coordinacion())) with check ((select public.es_coordinacion()));
create policy "Solo coordinación" on public.interest_centers
  for all to authenticated
  using ((select public.es_coordinacion())) with check ((select public.es_coordinacion()));
create policy "Solo coordinación" on public.center_offerings
  for all to authenticated
  using ((select public.es_coordinacion())) with check ((select public.es_coordinacion()));
create policy "Solo coordinación" on public.offering_grades
  for all to authenticated
  using ((select public.es_coordinacion())) with check ((select public.es_coordinacion()));
create policy "Solo coordinación" on public.assignments
  for all to authenticated
  using ((select public.es_coordinacion())) with check ((select public.es_coordinacion()));
create policy "Solo coordinación" on public.assignment_runs
  for all to authenticated
  using ((select public.es_coordinacion())) with check ((select public.es_coordinacion()));

create policy "Coordinación consulta el historial" on public.assignment_history
  for select to authenticated using ((select public.es_coordinacion()));

create policy "Coordinación administra estudiantes" on public.students
  for all to authenticated
  using ((select public.es_coordinacion())) with check ((select public.es_coordinacion()));
create policy "Estudiante ve su propia fila" on public.students
  for select to authenticated using (auth_user_id = (select auth.uid()));

create policy "Coordinación administra preferencias" on public.student_preferences
  for all to authenticated
  using ((select public.es_coordinacion())) with check ((select public.es_coordinacion()));
create policy "Estudiante ve sus preferencias" on public.student_preferences
  for select to authenticated using (student_id = (select public.mi_estudiante_id()));
create policy "Estudiante registra sus preferencias" on public.student_preferences
  for insert to authenticated
  with check (student_id = (select public.mi_estudiante_id()) and (select public.puedo_inscribirme()));
create policy "Estudiante cambia sus preferencias" on public.student_preferences
  for update to authenticated
  using (student_id = (select public.mi_estudiante_id()) and (select public.puedo_inscribirme()))
  with check (student_id = (select public.mi_estudiante_id()) and (select public.puedo_inscribirme()));
create policy "Estudiante borra sus preferencias" on public.student_preferences
  for delete to authenticated
  using (student_id = (select public.mi_estudiante_id()) and (select public.puedo_inscribirme()));
