-- Docente líder: estudiantes de UN grado del año activo con el centro de interés asignado a cada uno.
-- Para la pestaña «Estudiantes por grado» de «Mis Centros de Interés» (decisión del 13 dic 2026: cualquier
-- docente líder activo puede consultar cualquier grado; solo apellidos, nombres, grado, grupo, jornada y centro).
-- Igual que mis_estudiantes_docente(): security definer (el docente no lee tablas: RLS sigue en «solo
-- coordinación»), solo con la propuesta más reciente del año activo APROBADA, y sin código ni preferencias.
-- Sin asignación (pendiente, o cargado después de generar) → centro = null (la app muestra «Pendiente»).
-- Aplicada por el usuario desde el SQL Editor el 13 dic 2026 (el cuerpo es idéntico al registrado en la base).

create function public.estudiantes_por_grado_docente(p_grado text)
returns table (apellidos text, nombres text, grado text, grupo text, jornada text, centro text)
language sql stable security definer set search_path = '' as $$
  with ano as (select id from public.school_years where is_active),
  corrida as (select r.status from public.assignment_runs r join ano on ano.id = r.school_year_id
              order by r.id desc limit 1)
  select s.last_names, s.first_names, s.grade, s.school_group, s.school_shift, ic.name
  from public.students s
  join ano on ano.id = s.school_year_id
  left join public.assignments a on a.student_id = s.id and a.status = 'assigned'
  left join public.center_offerings co on co.id = a.offering_id
  left join public.interest_centers ic on ic.id = co.center_id
  where s.is_active and s.grade = p_grado
    and public.mi_docente_id() is not null
    and (select status from corrida) = 'approved'
  order by s.school_group, s.school_shift, s.last_names, s.first_names;
$$;
revoke execute on function public.estudiantes_por_grado_docente(text) from public, anon;
grant execute on function public.estudiantes_por_grado_docente(text) to authenticated;
