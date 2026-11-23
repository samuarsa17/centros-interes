-- "Agregar centro" en la pantalla Oferta: crea una oferta nueva en el año escolar activo, TODO O NADA.
-- - Reutiliza el centro (interest_centers) con el mismo nombre (sin tildes, mayúsculas ni espacios de más) o lo crea.
--   Si el centro ya existe, conserva SU línea y SU eje (son del centro, no de cada oferta).
-- - El docente se ELIGE de los existentes y activos (los docentes se crean en la pantalla Docentes).
-- - Sin docente: queda "Por definir" (inactiva). Activa exige docente.
-- - Rechaza: propuesta aprobada, textos vacíos o de más de 120 caracteres, sin grados o con grados inválidos,
--   cupo < 1, y la misma combinación año + centro + docente (también dos "Por definir" del mismo centro,
--   que la restricción UNIQUE no detecta porque trata cada NULL como distinto).
-- security invoker: aplican RLS ("Solo coordinación") y las restricciones de las tablas.

create or replace function public.crear_oferta(
  p_nombre  text,
  p_linea   text,
  p_eje     text,
  p_grados  text[],
  p_docente bigint,
  p_cupo    integer,
  p_activa  boolean
)
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_anos           integer;
  v_ano            bigint;
  v_nombre         text := btrim(regexp_replace(coalesce(p_nombre, ''), '\s+', ' ', 'g'));
  v_linea          text := btrim(regexp_replace(coalesce(p_linea, ''), '\s+', ' ', 'g'));
  v_eje            text := btrim(regexp_replace(coalesce(p_eje, ''), '\s+', ' ', 'g'));
  v_activa         boolean := coalesce(p_activa, false);
  v_grados         text[];
  v_docente_nombre text;
  v_docente_activo boolean;
  v_centro         bigint;
  v_centro_nombre  text;
  v_oferta         bigint;
begin
  if not coalesce((select public.es_coordinacion()), false) then
    raise exception 'Solo coordinación, con la verificación en dos pasos, puede agregar centros.' using errcode = '42501';
  end if;

  select count(*), min(id) into v_anos, v_ano from public.school_years where is_active;
  if v_anos <> 1 then
    raise exception 'Debe haber exactamente un año escolar activo (hay %).', v_anos;
  end if;

  if exists (
    select 1 from public.assignment_runs r
    where r.school_year_id = v_ano and r.status = 'approved'
      and r.id = (select max(x.id) from public.assignment_runs x where x.school_year_id = v_ano)
  ) then
    raise exception 'La propuesta está aprobada. Para cambiar la oferta, primero reábrela en Asignación.';
  end if;

  if v_nombre = '' then raise exception 'Escribe el nombre del Centro de Interés.'; end if;
  if length(v_nombre) > 120 then raise exception 'El nombre puede tener máximo 120 caracteres.'; end if;

  select array_agg(distinct g) into v_grados from unnest(coalesce(p_grados, '{}'::text[])) as g;
  if v_grados is null then raise exception 'Elige al menos un grado autorizado.'; end if;
  if exists (
    select 1 from unnest(v_grados) as g
    where g is null or g not in ('PREJARDIN', 'JARDIN', 'TRANSICION', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11')
  ) then
    raise exception 'Hay un grado que no es válido.';
  end if;

  if p_cupo is null or p_cupo < 1 then raise exception 'El cupo debe ser un número entero mayor que 0.'; end if;

  if p_docente is not null then
    select t.full_name, t.is_active into v_docente_nombre, v_docente_activo from public.teachers t where t.id = p_docente;
    if not found then raise exception 'Ese docente no existe. Recarga la página e inténtalo de nuevo.'; end if;
    if not v_docente_activo then raise exception 'Ese docente está inactivo. Actívalo primero en Docentes.'; end if;
  end if;
  if v_activa and p_docente is null then
    raise exception 'Para activar el centro, elige el docente líder. Sin docente queda "Por definir".';
  end if;

  -- El centro: el existente con ese nombre o uno nuevo.
  select c.id, c.name into v_centro, v_centro_nombre
  from public.interest_centers c
  -- Misma comparación que la app (claveDocente): sin tildes, sin mayúsculas y sin espacios de más.
  where translate(lower(btrim(regexp_replace(c.name, '\s+', ' ', 'g'))), 'áàäâéèëêíìïîóòöôúùüûñç', 'aaaaeeeeiiiioooouuuunc')
      = translate(lower(v_nombre), 'áàäâéèëêíìïîóòöôúùüûñç', 'aaaaeeeeiiiioooouuuunc')
  order by c.id
  limit 1;

  if v_centro is null then
    if v_linea = '' then raise exception 'Elige o escribe la línea de formación.'; end if;
    if v_eje = '' then raise exception 'Elige o escribe el eje.'; end if;
    if length(v_linea) > 120 or length(v_eje) > 120 then
      raise exception 'La línea de formación y el eje pueden tener máximo 120 caracteres.';
    end if;
    insert into public.interest_centers (name, training_line, interest_axis)
    values (v_nombre, v_linea, v_eje)
    returning id, name into v_centro, v_centro_nombre;
  end if;

  if exists (
    select 1 from public.center_offerings o
    where o.school_year_id = v_ano and o.center_id = v_centro and o.teacher_id is not distinct from p_docente
  ) then
    if p_docente is null then
      raise exception '«%» ya tiene una oferta "Por definir" en este año. Edítala en lugar de crear otra.', v_centro_nombre;
    end if;
    raise exception '«%» ya tiene una oferta con el docente % en este año.', v_centro_nombre, v_docente_nombre;
  end if;

  insert into public.center_offerings (school_year_id, center_id, teacher_id, capacity, is_active)
  values (v_ano, v_centro, p_docente, p_cupo, v_activa)
  returning id into v_oferta;

  insert into public.offering_grades (offering_id, grade)
  select v_oferta, g from unnest(v_grados) as g;

  return v_oferta;
end;
$$;

revoke execute on function public.crear_oferta(text, text, text, text[], bigint, integer, boolean) from public, anon;
grant execute on function public.crear_oferta(text, text, text, text[], bigint, integer, boolean) to authenticated;
