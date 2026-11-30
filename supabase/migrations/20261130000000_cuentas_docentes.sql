-- NO APLICADA (número provisional): revisar y aprobar antes de aplicar. Al aplicarla, renombrar con la versión real.
-- Cuentas de DOCENTES líderes: el docente entra con su correo institucional (rol "docente", sin verificación
-- en dos pasos) y solo puede ver sus centros del año activo y, con la propuesta APROBADA, los estudiantes
-- asignados a ellos (apellidos, nombres, grado, grupo y jornada). No lee ninguna tabla directamente:
-- las políticas RLS no cambian ("Solo coordinación" en teachers, assignments, students…).

-- Parte 1: vínculo docente ↔ cuenta y correo único
alter table public.teachers
  add column auth_user_id uuid unique references auth.users (id) on delete set null;

alter table public.teachers
  add constraint teachers_email_formato
  check (email is null or (length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'));

create unique index teachers_email_unico on public.teachers (lower(email)) where email is not null;

-- Parte 2: funciones auxiliares (mismo modelo que es_estudiante y mi_estudiante_id)
create function public.es_docente() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'rol', '') = 'docente';
$$;

-- security definer: el docente no puede leer teachers (RLS "Solo coordinación").
create function public.mi_docente_id() returns bigint
language sql stable security definer set search_path = '' as $$
  select t.id from public.teachers t
  where public.es_docente() and t.auth_user_id = (select auth.uid()) and t.is_active;
$$;

-- Parte 3: lo que ve el docente
-- Sus ofertas del año activo, con el estado de la propuesta más reciente del año.
create function public.mis_centros_docente()
returns table (
  offering_id bigint, nombre text, linea_formacion text, eje text,
  grados text[], activa boolean, estado_propuesta text
)
language sql stable security definer set search_path = '' as $$
  with ano as (
    select id from public.school_years where is_active
  ), corrida as (
    select r.status from public.assignment_runs r join ano on ano.id = r.school_year_id
    order by r.id desc limit 1
  )
  select co.id, ic.name, ic.training_line, ic.interest_axis,
         coalesce((select array_agg(og.grade order by og.grade) from public.offering_grades og
                   where og.offering_id = co.id), '{}'),
         co.is_active,
         case (select status from corrida)
           when 'approved' then 'aprobada'
           when 'draft' then 'borrador'
           else 'sin_propuesta'
         end
  from public.center_offerings co
  join ano on ano.id = co.school_year_id
  join public.interest_centers ic on ic.id = co.center_id
  where co.teacher_id = public.mi_docente_id()
  order by ic.name;
$$;

-- Estudiantes asignados a sus ofertas, SOLO si la propuesta más reciente del año activo está aprobada.
-- (guardar_propuesta borra las asignaciones anteriores del año: las que hay son de la propuesta más reciente.)
create function public.mis_estudiantes_docente()
returns table (offering_id bigint, apellidos text, nombres text, grado text, grupo text, jornada text)
language sql stable security definer set search_path = '' as $$
  with ano as (
    select id from public.school_years where is_active
  ), corrida as (
    select r.status from public.assignment_runs r join ano on ano.id = r.school_year_id
    order by r.id desc limit 1
  )
  select a.offering_id, s.last_names, s.first_names, s.grade, s.school_group, s.school_shift
  from public.assignments a
  join public.center_offerings co on co.id = a.offering_id
  join ano on ano.id = co.school_year_id
  join public.students s on s.id = a.student_id
  where a.status = 'assigned'
    and s.is_active
    and co.teacher_id = public.mi_docente_id()
    and (select status from corrida) = 'approved'
  order by a.offering_id, s.last_names, s.first_names;
$$;

-- Parte 4: permisos (nadie sin sesión; las funciones revisan el rol por dentro)
revoke execute on function public.es_docente(), public.mi_docente_id(),
  public.mis_centros_docente(), public.mis_estudiantes_docente() from public, anon;
grant execute on function public.es_docente(), public.mi_docente_id(),
  public.mis_centros_docente(), public.mis_estudiantes_docente() to authenticated;
