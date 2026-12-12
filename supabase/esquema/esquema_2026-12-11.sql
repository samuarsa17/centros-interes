--
-- PostgreSQL database dump
--

\restrict I88DHWDFCStNkgdl9E9Ix3r0SveFHpOQ2nMSsYq8T3ie30gzHYB8o4wOoDcTsDG

-- Dumped from database version 17.11
-- Dumped by pg_dump version 19.0 (Postgres.app)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: public; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA IF NOT EXISTS public; -- (cambiado: Supabase ya trae el esquema public)


--
-- Name: SCHEMA public; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON SCHEMA public IS 'standard public schema';


--
-- Name: ajustar_asignacion(bigint, bigint, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.ajustar_asignacion(p_estudiante bigint, p_oferta bigint, p_motivo text) RETURNS void
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_estado text;
  v_rango smallint;
begin
  if not public.es_coordinacion() then
    raise exception 'Solo coordinación, con verificación en dos pasos, puede ajustar asignaciones.';
  end if;
  if p_motivo is null or length(trim(p_motivo)) < 5 then
    raise exception 'Escribe un motivo de al menos 5 caracteres.';
  end if;
  select r.status into v_estado
  from public.assignments a join public.assignment_runs r on r.id = a.run_id
  where a.student_id = p_estudiante;
  if not found then
    raise exception 'El estudiante no tiene asignación en la propuesta actual.';
  end if;
  if v_estado <> 'draft' then
    raise exception 'La propuesta está aprobada. Reábrela para hacer ajustes.';
  end if;
  if p_oferta is not null then
    select preference_rank into v_rango from public.student_preferences
    where student_id = p_estudiante and offering_id = p_oferta;
  end if;

  perform set_config('app.change_reason', trim(p_motivo), true);
  update public.assignments
  set offering_id = p_oferta,
      status = case when p_oferta is null then 'pending' else 'assigned' end,
      preference_rank = v_rango,
      origin = case when p_oferta is null then null else 'manual' end,
      assigned_at = case when p_oferta is null then null else now() end
  where student_id = p_estudiante;
end;
$$;


--
-- Name: aprobar_propuesta(bigint); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.aprobar_propuesta(p_corrida bigint) RETURNS void
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
begin
  if not public.es_coordinacion() then
    raise exception 'Solo coordinación, con verificación en dos pasos, puede aprobar la propuesta.';
  end if;
  update public.assignment_runs r
  set status = 'approved', approved_by = auth.uid(), approved_at = now()
  where r.id = p_corrida and r.status = 'draft'
    and r.id = (select max(id) from public.assignment_runs r2 where r2.school_year_id = r.school_year_id);
  if not found then
    raise exception 'Solo se puede aprobar la propuesta más reciente, y debe estar en borrador.';
  end if;
end;
$$;


--
-- Name: crear_oferta(text, text, text, text[], bigint, integer, boolean); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.crear_oferta(p_nombre text, p_linea text, p_eje text, p_grados text[], p_docente bigint, p_cupo integer, p_activa boolean) RETURNS bigint
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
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


--
-- Name: cuentas_coordinacion(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.cuentas_coordinacion() RETURNS TABLE(id uuid, correo text)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select u.id, u.email::text
  from auth.users u
  where (select public.es_coordinacion())
    and u.raw_app_meta_data ->> 'rol' = 'coordinacion';
$$;


--
-- Name: es_coordinacion(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.es_coordinacion() RETURNS boolean
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'rol', '') = 'coordinacion'
     and coalesce(auth.jwt() ->> 'aal', '') = 'aal2';
$$;


--
-- Name: es_docente(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.es_docente() RETURNS boolean
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'rol', '') = 'docente';
$$;


--
-- Name: es_estudiante(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.es_estudiante() RETURNS boolean
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'rol', '') = 'estudiante';
$$;


--
-- Name: guardar_mis_preferencias(bigint[]); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guardar_mis_preferencias(p_ofertas bigint[]) RETURNS void
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_estudiante bigint;
  v_requeridas int;
begin
  v_estudiante := public.mi_estudiante_id();
  if v_estudiante is null then
    raise exception 'No se encontró tu registro de estudiante.';
  end if;
  if not public.puedo_inscribirme() then
    raise exception 'La inscripción no está abierta.';
  end if;

  select least(3, count(*)) into v_requeridas from public.mi_oferta();
  if p_ofertas is null or cardinality(p_ofertas) <> v_requeridas then
    raise exception 'Debes elegir % Centros de Interés.', v_requeridas;
  end if;
  if (select count(distinct x) from unnest(p_ofertas) as x) <> cardinality(p_ofertas) then
    raise exception 'No puedes repetir un Centro de Interés.';
  end if;

  delete from public.student_preferences where student_id = v_estudiante;
  insert into public.student_preferences (student_id, offering_id, preference_rank)
  select v_estudiante, t.oferta, t.orden::smallint
  from unnest(p_ofertas) with ordinality as t(oferta, orden);
end;
$$;


--
-- Name: guardar_propuesta(bigint, boolean, jsonb); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.guardar_propuesta(p_semilla bigint, p_proporcional boolean, p_asignaciones jsonb) RETURNS bigint
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
declare
  v_anio bigint;
  v_corrida bigint;
begin
  if not public.es_coordinacion() then
    raise exception 'Solo coordinación, con verificación en dos pasos, puede guardar la propuesta.';
  end if;
  select id into v_anio from public.school_years where is_active;
  if v_anio is null then
    raise exception 'No hay un año escolar activo.';
  end if;
  if exists (select 1 from public.assignment_runs where school_year_id = v_anio and status = 'approved') then
    raise exception 'Ya hay una propuesta aprobada. Reábrela antes de generar una nueva.';
  end if;
  if exists (select 1 from jsonb_array_elements(p_asignaciones) a
             left join public.students s on s.id = (a->>'student_id')::bigint
             where s.id is null or s.school_year_id <> v_anio) then
    raise exception 'La propuesta incluye estudiantes que no son del año escolar activo.';
  end if;

  delete from public.assignments a using public.students s
  where s.id = a.student_id and s.school_year_id = v_anio;

  insert into public.assignment_runs (school_year_id, seed, proportional_by_group)
  values (v_anio, p_semilla, p_proporcional) returning id into v_corrida;

  insert into public.assignments
    (student_id, offering_id, status, preference_rank, origin, run_id, assigned_at, notes)
  select (a->>'student_id')::bigint,
         (a->>'offering_id')::bigint,
         case when a->>'offering_id' is null then 'pending' else 'assigned' end,
         (a->>'preference_rank')::smallint,
         case when a->>'offering_id' is null then null else a->>'origin' end,
         v_corrida,
         case when a->>'offering_id' is null then null else now() end,
         a->>'notes'
  from jsonb_array_elements(p_asignaciones) as a;

  return v_corrida;
end;
$$;


--
-- Name: log_assignment_change(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.log_assignment_change() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if new.offering_id is not distinct from old.offering_id
     and new.status = old.status then
    return new;
  end if;
  insert into public.assignment_history
    (assignment_id, student_id, previous_offering_id, new_offering_id, change_reason, changed_by)
  values
    (new.id, new.student_id, old.offering_id, new.offering_id,
     nullif(current_setting('app.change_reason', true), ''), auth.uid());
  return new;
end;
$$;


--
-- Name: log_assignment_run_event(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.log_assignment_run_event() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if tg_op = 'INSERT' then
    insert into public.assignment_run_events (run_id, school_year_id, event, created_by, created_at)
    values (new.id, new.school_year_id, 'generada', coalesce(new.created_by, auth.uid()), now());
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status then
    if new.status = 'approved' then
      insert into public.assignment_run_events (run_id, school_year_id, event, created_by, created_at)
      values (new.id, new.school_year_id, 'aprobada', coalesce(new.approved_by, auth.uid()), now());
    elsif new.status = 'draft' and old.status = 'approved' then
      insert into public.assignment_run_events (run_id, school_year_id, event, reason, created_by, created_at)
      values (new.id, new.school_year_id, 'reabierta', new.reopen_reason, coalesce(new.reopened_by, auth.uid()), now());
    end if;
  end if;
  return null;
end;
$$;


--
-- Name: mi_docente_id(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.mi_docente_id() RETURNS bigint
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select t.id from public.teachers t
  where public.es_docente() and t.auth_user_id = (select auth.uid()) and t.is_active;
$$;


--
-- Name: mi_estudiante_id(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.mi_estudiante_id() RETURNS bigint
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  select id from public.students
  where auth_user_id = (select auth.uid()) and is_active;
$$;


--
-- Name: mi_oferta(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.mi_oferta() RETURNS TABLE(offering_id bigint, nombre text, linea_formacion text, eje text)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select co.id, ic.name, ic.training_line, ic.interest_axis
  from public.students s
  join public.center_offerings co on co.school_year_id = s.school_year_id and co.is_active
  join public.offering_grades og on og.offering_id = co.id and og.grade = s.grade
  join public.interest_centers ic on ic.id = co.center_id
  where s.auth_user_id = (select auth.uid()) and s.is_active
  order by ic.name;
$$;


--
-- Name: mis_centros_docente(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.mis_centros_docente() RETURNS TABLE(offering_id bigint, nombre text, linea_formacion text, eje text, grados text[], activa boolean, estado_propuesta text)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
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


--
-- Name: mis_estudiantes_docente(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.mis_estudiantes_docente() RETURNS TABLE(offering_id bigint, apellidos text, nombres text, grado text, grupo text, jornada text)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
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


--
-- Name: puedo_inscribirme(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.puedo_inscribirme() RETURNS boolean
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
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


--
-- Name: reabrir_propuesta(bigint, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.reabrir_propuesta(p_corrida bigint, p_motivo text) RETURNS void
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
begin
  if not public.es_coordinacion() then
    raise exception 'Solo coordinación, con verificación en dos pasos, puede reabrir la propuesta.';
  end if;
  if p_motivo is null or length(trim(p_motivo)) < 5 then
    raise exception 'Escribe un motivo de al menos 5 caracteres.';
  end if;
  update public.assignment_runs
  set status = 'draft', approved_by = null, approved_at = null,
      reopened_at = now(), reopened_by = auth.uid(), reopen_reason = trim(p_motivo)
  where id = p_corrida and status = 'approved';
  if not found then
    raise exception 'La propuesta no está aprobada.';
  end if;
end;
$$;


--
-- Name: validate_assignment_active_offering(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.validate_assignment_active_offering() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if new.status = 'assigned' and not exists (
    select 1 from public.center_offerings where id = new.offering_id and is_active
  ) then
    raise exception 'Este Centro de Interés no está activo.';
  end if;
  return new;
end;
$$;


--
-- Name: validate_assignment_capacity(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.validate_assignment_capacity() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
    max_capacity INTEGER;
    current_assignments INTEGER;
BEGIN
    IF NEW.status <> 'assigned' THEN
        RETURN NEW;
    END IF;

    SELECT capacity
    INTO max_capacity
    FROM center_offerings
    WHERE id = NEW.offering_id
    FOR UPDATE;

    IF max_capacity IS NULL THEN
        RAISE EXCEPTION 'La oferta del Centro de Interés no existe.';
    END IF;

    SELECT COUNT(*)
    INTO current_assignments
    FROM assignments
    WHERE offering_id = NEW.offering_id
      AND status = 'assigned'
      AND id IS DISTINCT FROM NEW.id;

    IF current_assignments >= max_capacity THEN
        RAISE EXCEPTION
            'No hay cupos disponibles en este Centro de Interés.';
    END IF;

    RETURN NEW;
END;
$$;


--
-- Name: validate_assignment_grade(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.validate_assignment_grade() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
    student_grade TEXT;
BEGIN
    IF NEW.status = 'assigned' THEN

        SELECT grade
        INTO student_grade
        FROM students
        WHERE id = NEW.student_id;

        IF NOT EXISTS (
            SELECT 1
            FROM offering_grades og
            WHERE og.offering_id = NEW.offering_id
              AND og.grade = student_grade
        ) THEN
            RAISE EXCEPTION
                'El centro no está autorizado para el grado de este estudiante.';
        END IF;

    END IF;

    RETURN NEW;
END;
$$;


--
-- Name: validate_offering_update(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.validate_offering_update() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_asignados int;
begin
  select count(*) into v_asignados
  from public.assignments where offering_id = new.id and status = 'assigned';

  if new.capacity < v_asignados then
    raise exception 'No puedes bajar el cupo a % porque ya hay % estudiantes asignados.', new.capacity, v_asignados;
  end if;
  if old.is_active and not new.is_active and v_asignados > 0 then
    raise exception 'No puedes desactivar un centro que tiene % estudiantes asignados.', v_asignados;
  end if;
  if new.is_active and new.teacher_id is null then
    raise exception 'Para activar el centro hace falta un docente líder.';
  end if;
  return new;
end;
$$;


--
-- Name: validate_student_preference(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.validate_student_preference() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: assignment_history; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.assignment_history (
    id bigint NOT NULL,
    assignment_id bigint,
    previous_offering_id bigint,
    new_offering_id bigint,
    change_reason text,
    changed_at timestamp with time zone DEFAULT now() NOT NULL,
    student_id bigint,
    changed_by uuid DEFAULT auth.uid()
);


--
-- Name: assignment_history_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.assignment_history ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.assignment_history_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: assignment_run_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.assignment_run_events (
    id bigint NOT NULL,
    run_id bigint,
    school_year_id bigint NOT NULL,
    event text NOT NULL,
    reason text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT assignment_run_events_event_check CHECK ((event = ANY (ARRAY['generada'::text, 'aprobada'::text, 'reabierta'::text])))
);


--
-- Name: assignment_run_events_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.assignment_run_events ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.assignment_run_events_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: assignment_runs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.assignment_runs (
    id bigint NOT NULL,
    school_year_id bigint NOT NULL,
    seed bigint NOT NULL,
    proportional_by_group boolean DEFAULT true NOT NULL,
    status text DEFAULT 'draft'::text NOT NULL,
    created_by uuid DEFAULT auth.uid(),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    approved_by uuid,
    approved_at timestamp with time zone,
    reopened_at timestamp with time zone,
    reopened_by uuid,
    reopen_reason text,
    CONSTRAINT assignment_runs_check CHECK (((status = 'approved'::text) = (approved_at IS NOT NULL))),
    CONSTRAINT assignment_runs_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'approved'::text])))
);


--
-- Name: assignment_runs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.assignment_runs ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.assignment_runs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: assignments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.assignments (
    id bigint NOT NULL,
    student_id bigint NOT NULL,
    offering_id bigint,
    preference_rank smallint,
    status text DEFAULT 'pending'::text NOT NULL,
    assigned_at timestamp with time zone,
    notes text,
    run_id bigint,
    origin text,
    CONSTRAINT assignments_check CHECK ((((status = 'assigned'::text) AND (offering_id IS NOT NULL)) OR ((status = 'pending'::text) AND (offering_id IS NULL)))),
    CONSTRAINT assignments_origin_check CHECK ((origin = ANY (ARRAY['algorithm'::text, 'preschool'::text, 'manual'::text]))),
    CONSTRAINT assignments_preference_rank_check CHECK (((preference_rank >= 1) AND (preference_rank <= 3))),
    CONSTRAINT assignments_status_check CHECK ((status = ANY (ARRAY['assigned'::text, 'pending'::text])))
);


--
-- Name: assignments_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.assignments ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.assignments_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: center_offerings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.center_offerings (
    id bigint NOT NULL,
    school_year_id bigint NOT NULL,
    center_id bigint NOT NULL,
    teacher_id bigint,
    capacity integer DEFAULT 35 NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    CONSTRAINT center_offerings_capacity_check CHECK ((capacity > 0))
);


--
-- Name: center_offerings_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.center_offerings ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.center_offerings_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: interest_centers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.interest_centers (
    id bigint NOT NULL,
    name text NOT NULL,
    training_line text,
    interest_axis text,
    description text,
    is_active boolean DEFAULT true NOT NULL
);


--
-- Name: interest_centers_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.interest_centers ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.interest_centers_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: offering_grades; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.offering_grades (
    id bigint NOT NULL,
    offering_id bigint NOT NULL,
    grade text NOT NULL,
    CONSTRAINT offering_grades_grade_valido CHECK ((grade = ANY (ARRAY['PREJARDIN'::text, 'JARDIN'::text, 'TRANSICION'::text, '1'::text, '2'::text, '3'::text, '4'::text, '5'::text, '6'::text, '7'::text, '8'::text, '9'::text, '10'::text, '11'::text])))
);


--
-- Name: offering_grades_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.offering_grades ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.offering_grades_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: school_years; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.school_years (
    id bigint NOT NULL,
    year integer NOT NULL,
    is_active boolean DEFAULT false NOT NULL,
    enrollment_opens_at timestamp with time zone,
    enrollment_closes_at timestamp with time zone,
    CONSTRAINT school_years_fechas_inscripcion CHECK (((enrollment_opens_at IS NULL) OR (enrollment_closes_at IS NULL) OR (enrollment_closes_at > enrollment_opens_at)))
);


--
-- Name: school_years_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.school_years ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.school_years_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: student_preferences; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.student_preferences (
    id bigint NOT NULL,
    student_id bigint NOT NULL,
    offering_id bigint NOT NULL,
    preference_rank smallint NOT NULL,
    CONSTRAINT student_preferences_preference_rank_check CHECK (((preference_rank >= 1) AND (preference_rank <= 3)))
);


--
-- Name: student_preferences_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.student_preferences ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.student_preferences_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: students; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.students (
    id bigint NOT NULL,
    school_year_id bigint NOT NULL,
    institutional_code text NOT NULL,
    last_names text NOT NULL,
    first_names text NOT NULL,
    grade text NOT NULL,
    school_group text,
    school_shift text,
    is_active boolean DEFAULT true NOT NULL,
    auth_user_id uuid,
    CONSTRAINT students_grade_valido CHECK ((grade = ANY (ARRAY['PREJARDIN'::text, 'JARDIN'::text, 'TRANSICION'::text, '1'::text, '2'::text, '3'::text, '4'::text, '5'::text, '6'::text, '7'::text, '8'::text, '9'::text, '10'::text, '11'::text])))
);


--
-- Name: students_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.students ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.students_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: teachers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.teachers (
    id bigint NOT NULL,
    full_name text NOT NULL,
    email text,
    is_active boolean DEFAULT true NOT NULL,
    auth_user_id uuid,
    CONSTRAINT teachers_email_formato CHECK (((email IS NULL) OR ((length(email) <= 254) AND (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'::text))))
);


--
-- Name: teachers_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.teachers ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.teachers_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: assignment_history assignment_history_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignment_history
    ADD CONSTRAINT assignment_history_pkey PRIMARY KEY (id);


--
-- Name: assignment_run_events assignment_run_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignment_run_events
    ADD CONSTRAINT assignment_run_events_pkey PRIMARY KEY (id);


--
-- Name: assignment_runs assignment_runs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignment_runs
    ADD CONSTRAINT assignment_runs_pkey PRIMARY KEY (id);


--
-- Name: assignments assignments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignments
    ADD CONSTRAINT assignments_pkey PRIMARY KEY (id);


--
-- Name: assignments assignments_student_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignments
    ADD CONSTRAINT assignments_student_id_key UNIQUE (student_id);


--
-- Name: center_offerings center_offerings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.center_offerings
    ADD CONSTRAINT center_offerings_pkey PRIMARY KEY (id);


--
-- Name: center_offerings center_offerings_year_center_teacher_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.center_offerings
    ADD CONSTRAINT center_offerings_year_center_teacher_key UNIQUE (school_year_id, center_id, teacher_id);


--
-- Name: interest_centers interest_centers_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.interest_centers
    ADD CONSTRAINT interest_centers_name_key UNIQUE (name);


--
-- Name: interest_centers interest_centers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.interest_centers
    ADD CONSTRAINT interest_centers_pkey PRIMARY KEY (id);


--
-- Name: offering_grades offering_grades_offering_id_grade_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.offering_grades
    ADD CONSTRAINT offering_grades_offering_id_grade_key UNIQUE (offering_id, grade);


--
-- Name: offering_grades offering_grades_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.offering_grades
    ADD CONSTRAINT offering_grades_pkey PRIMARY KEY (id);


--
-- Name: school_years school_years_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.school_years
    ADD CONSTRAINT school_years_pkey PRIMARY KEY (id);


--
-- Name: school_years school_years_year_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.school_years
    ADD CONSTRAINT school_years_year_key UNIQUE (year);


--
-- Name: student_preferences student_preferences_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.student_preferences
    ADD CONSTRAINT student_preferences_pkey PRIMARY KEY (id);


--
-- Name: student_preferences student_preferences_student_id_offering_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.student_preferences
    ADD CONSTRAINT student_preferences_student_id_offering_id_key UNIQUE (student_id, offering_id);


--
-- Name: student_preferences student_preferences_student_id_preference_rank_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.student_preferences
    ADD CONSTRAINT student_preferences_student_id_preference_rank_key UNIQUE (student_id, preference_rank);


--
-- Name: students students_auth_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.students
    ADD CONSTRAINT students_auth_user_id_key UNIQUE (auth_user_id);


--
-- Name: students students_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.students
    ADD CONSTRAINT students_pkey PRIMARY KEY (id);


--
-- Name: students students_school_year_id_institutional_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.students
    ADD CONSTRAINT students_school_year_id_institutional_code_key UNIQUE (school_year_id, institutional_code);


--
-- Name: teachers teachers_auth_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.teachers
    ADD CONSTRAINT teachers_auth_user_id_key UNIQUE (auth_user_id);


--
-- Name: teachers teachers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.teachers
    ADD CONSTRAINT teachers_pkey PRIMARY KEY (id);


--
-- Name: assignment_run_events_run_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX assignment_run_events_run_idx ON public.assignment_run_events USING btree (run_id);


--
-- Name: assignment_run_events_year_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX assignment_run_events_year_idx ON public.assignment_run_events USING btree (school_year_id, created_at);


--
-- Name: assignment_runs_una_aprobada; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX assignment_runs_una_aprobada ON public.assignment_runs USING btree (school_year_id) WHERE (status = 'approved'::text);


--
-- Name: teachers_email_unico; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX teachers_email_unico ON public.teachers USING btree (lower(email)) WHERE (email IS NOT NULL);


--
-- Name: teachers_nombre_unico; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX teachers_nombre_unico ON public.teachers USING btree (lower(regexp_replace(btrim(full_name), '\s+'::text, ' '::text, 'g'::text)));


--
-- Name: assignments check_assignment_active_offering; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER check_assignment_active_offering BEFORE INSERT OR UPDATE ON public.assignments FOR EACH ROW EXECUTE FUNCTION public.validate_assignment_active_offering();


--
-- Name: assignments check_assignment_capacity; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER check_assignment_capacity BEFORE INSERT OR UPDATE OF student_id, offering_id, status ON public.assignments FOR EACH ROW EXECUTE FUNCTION public.validate_assignment_capacity();


--
-- Name: assignments check_assignment_grade; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER check_assignment_grade BEFORE INSERT OR UPDATE OF student_id, offering_id, status ON public.assignments FOR EACH ROW EXECUTE FUNCTION public.validate_assignment_grade();


--
-- Name: center_offerings check_offering_update; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER check_offering_update BEFORE UPDATE ON public.center_offerings FOR EACH ROW EXECUTE FUNCTION public.validate_offering_update();


--
-- Name: student_preferences check_student_preference; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER check_student_preference BEFORE INSERT OR UPDATE ON public.student_preferences FOR EACH ROW EXECUTE FUNCTION public.validate_student_preference();


--
-- Name: assignments log_assignment_change; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER log_assignment_change AFTER UPDATE ON public.assignments FOR EACH ROW EXECUTE FUNCTION public.log_assignment_change();


--
-- Name: assignment_runs log_assignment_run_event; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER log_assignment_run_event AFTER INSERT OR UPDATE OF status ON public.assignment_runs FOR EACH ROW EXECUTE FUNCTION public.log_assignment_run_event();


--
-- Name: assignment_history assignment_history_assignment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignment_history
    ADD CONSTRAINT assignment_history_assignment_id_fkey FOREIGN KEY (assignment_id) REFERENCES public.assignments(id) ON DELETE SET NULL;


--
-- Name: assignment_history assignment_history_changed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignment_history
    ADD CONSTRAINT assignment_history_changed_by_fkey FOREIGN KEY (changed_by) REFERENCES auth.users(id);


--
-- Name: assignment_history assignment_history_new_offering_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignment_history
    ADD CONSTRAINT assignment_history_new_offering_id_fkey FOREIGN KEY (new_offering_id) REFERENCES public.center_offerings(id);


--
-- Name: assignment_history assignment_history_previous_offering_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignment_history
    ADD CONSTRAINT assignment_history_previous_offering_id_fkey FOREIGN KEY (previous_offering_id) REFERENCES public.center_offerings(id);


--
-- Name: assignment_history assignment_history_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignment_history
    ADD CONSTRAINT assignment_history_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.students(id);


--
-- Name: assignment_run_events assignment_run_events_run_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignment_run_events
    ADD CONSTRAINT assignment_run_events_run_id_fkey FOREIGN KEY (run_id) REFERENCES public.assignment_runs(id) ON DELETE SET NULL;


--
-- Name: assignment_run_events assignment_run_events_school_year_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignment_run_events
    ADD CONSTRAINT assignment_run_events_school_year_id_fkey FOREIGN KEY (school_year_id) REFERENCES public.school_years(id);


--
-- Name: assignment_runs assignment_runs_approved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignment_runs
    ADD CONSTRAINT assignment_runs_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES auth.users(id);


--
-- Name: assignment_runs assignment_runs_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignment_runs
    ADD CONSTRAINT assignment_runs_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);


--
-- Name: assignment_runs assignment_runs_reopened_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignment_runs
    ADD CONSTRAINT assignment_runs_reopened_by_fkey FOREIGN KEY (reopened_by) REFERENCES auth.users(id);


--
-- Name: assignment_runs assignment_runs_school_year_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignment_runs
    ADD CONSTRAINT assignment_runs_school_year_id_fkey FOREIGN KEY (school_year_id) REFERENCES public.school_years(id);


--
-- Name: assignments assignments_offering_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignments
    ADD CONSTRAINT assignments_offering_id_fkey FOREIGN KEY (offering_id) REFERENCES public.center_offerings(id);


--
-- Name: assignments assignments_run_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignments
    ADD CONSTRAINT assignments_run_id_fkey FOREIGN KEY (run_id) REFERENCES public.assignment_runs(id);


--
-- Name: assignments assignments_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignments
    ADD CONSTRAINT assignments_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.students(id) ON DELETE CASCADE;


--
-- Name: center_offerings center_offerings_center_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.center_offerings
    ADD CONSTRAINT center_offerings_center_id_fkey FOREIGN KEY (center_id) REFERENCES public.interest_centers(id);


--
-- Name: center_offerings center_offerings_school_year_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.center_offerings
    ADD CONSTRAINT center_offerings_school_year_id_fkey FOREIGN KEY (school_year_id) REFERENCES public.school_years(id);


--
-- Name: center_offerings center_offerings_teacher_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.center_offerings
    ADD CONSTRAINT center_offerings_teacher_id_fkey FOREIGN KEY (teacher_id) REFERENCES public.teachers(id);


--
-- Name: offering_grades offering_grades_offering_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.offering_grades
    ADD CONSTRAINT offering_grades_offering_id_fkey FOREIGN KEY (offering_id) REFERENCES public.center_offerings(id) ON DELETE CASCADE;


--
-- Name: student_preferences student_preferences_offering_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.student_preferences
    ADD CONSTRAINT student_preferences_offering_id_fkey FOREIGN KEY (offering_id) REFERENCES public.center_offerings(id);


--
-- Name: student_preferences student_preferences_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.student_preferences
    ADD CONSTRAINT student_preferences_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.students(id) ON DELETE CASCADE;


--
-- Name: students students_auth_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.students
    ADD CONSTRAINT students_auth_user_id_fkey FOREIGN KEY (auth_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: students students_school_year_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.students
    ADD CONSTRAINT students_school_year_id_fkey FOREIGN KEY (school_year_id) REFERENCES public.school_years(id);


--
-- Name: teachers teachers_auth_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.teachers
    ADD CONSTRAINT teachers_auth_user_id_fkey FOREIGN KEY (auth_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;


--
-- Name: assignment_run_events Coordinacion lee el historial de propuestas; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Coordinacion lee el historial de propuestas" ON public.assignment_run_events FOR SELECT TO authenticated USING (public.es_coordinacion());


--
-- Name: students Coordinación administra estudiantes; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Coordinación administra estudiantes" ON public.students TO authenticated USING (( SELECT public.es_coordinacion() AS es_coordinacion)) WITH CHECK (( SELECT public.es_coordinacion() AS es_coordinacion));


--
-- Name: school_years Coordinación administra los años escolares; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Coordinación administra los años escolares" ON public.school_years TO authenticated USING (( SELECT public.es_coordinacion() AS es_coordinacion)) WITH CHECK (( SELECT public.es_coordinacion() AS es_coordinacion));


--
-- Name: student_preferences Coordinación administra preferencias; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Coordinación administra preferencias" ON public.student_preferences TO authenticated USING (( SELECT public.es_coordinacion() AS es_coordinacion)) WITH CHECK (( SELECT public.es_coordinacion() AS es_coordinacion));


--
-- Name: assignment_history Coordinación consulta el historial; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Coordinación consulta el historial" ON public.assignment_history FOR SELECT TO authenticated USING (( SELECT public.es_coordinacion() AS es_coordinacion));


--
-- Name: student_preferences Estudiante borra sus preferencias; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Estudiante borra sus preferencias" ON public.student_preferences FOR DELETE TO authenticated USING (((student_id = ( SELECT public.mi_estudiante_id() AS mi_estudiante_id)) AND ( SELECT public.puedo_inscribirme() AS puedo_inscribirme)));


--
-- Name: student_preferences Estudiante cambia sus preferencias; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Estudiante cambia sus preferencias" ON public.student_preferences FOR UPDATE TO authenticated USING (((student_id = ( SELECT public.mi_estudiante_id() AS mi_estudiante_id)) AND ( SELECT public.puedo_inscribirme() AS puedo_inscribirme))) WITH CHECK (((student_id = ( SELECT public.mi_estudiante_id() AS mi_estudiante_id)) AND ( SELECT public.puedo_inscribirme() AS puedo_inscribirme)));


--
-- Name: student_preferences Estudiante registra sus preferencias; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Estudiante registra sus preferencias" ON public.student_preferences FOR INSERT TO authenticated WITH CHECK (((student_id = ( SELECT public.mi_estudiante_id() AS mi_estudiante_id)) AND ( SELECT public.puedo_inscribirme() AS puedo_inscribirme)));


--
-- Name: students Estudiante ve su propia fila; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Estudiante ve su propia fila" ON public.students FOR SELECT TO authenticated USING ((auth_user_id = ( SELECT auth.uid() AS uid)));


--
-- Name: student_preferences Estudiante ve sus preferencias; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Estudiante ve sus preferencias" ON public.student_preferences FOR SELECT TO authenticated USING ((student_id = ( SELECT public.mi_estudiante_id() AS mi_estudiante_id)));


--
-- Name: assignment_runs Solo coordinación; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Solo coordinación" ON public.assignment_runs TO authenticated USING (( SELECT public.es_coordinacion() AS es_coordinacion)) WITH CHECK (( SELECT public.es_coordinacion() AS es_coordinacion));


--
-- Name: assignments Solo coordinación; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Solo coordinación" ON public.assignments TO authenticated USING (( SELECT public.es_coordinacion() AS es_coordinacion)) WITH CHECK (( SELECT public.es_coordinacion() AS es_coordinacion));


--
-- Name: center_offerings Solo coordinación; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Solo coordinación" ON public.center_offerings TO authenticated USING (( SELECT public.es_coordinacion() AS es_coordinacion)) WITH CHECK (( SELECT public.es_coordinacion() AS es_coordinacion));


--
-- Name: interest_centers Solo coordinación; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Solo coordinación" ON public.interest_centers TO authenticated USING (( SELECT public.es_coordinacion() AS es_coordinacion)) WITH CHECK (( SELECT public.es_coordinacion() AS es_coordinacion));


--
-- Name: offering_grades Solo coordinación; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Solo coordinación" ON public.offering_grades TO authenticated USING (( SELECT public.es_coordinacion() AS es_coordinacion)) WITH CHECK (( SELECT public.es_coordinacion() AS es_coordinacion));


--
-- Name: teachers Solo coordinación; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Solo coordinación" ON public.teachers TO authenticated USING (( SELECT public.es_coordinacion() AS es_coordinacion)) WITH CHECK (( SELECT public.es_coordinacion() AS es_coordinacion));


--
-- Name: school_years Usuarios con sesión ven los años escolares; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY "Usuarios con sesión ven los años escolares" ON public.school_years FOR SELECT TO authenticated USING (true);


--
-- Name: assignment_history; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.assignment_history ENABLE ROW LEVEL SECURITY;

--
-- Name: assignment_run_events; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.assignment_run_events ENABLE ROW LEVEL SECURITY;

--
-- Name: assignment_runs; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.assignment_runs ENABLE ROW LEVEL SECURITY;

--
-- Name: assignments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;

--
-- Name: center_offerings; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.center_offerings ENABLE ROW LEVEL SECURITY;

--
-- Name: interest_centers; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.interest_centers ENABLE ROW LEVEL SECURITY;

--
-- Name: offering_grades; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.offering_grades ENABLE ROW LEVEL SECURITY;

--
-- Name: school_years; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.school_years ENABLE ROW LEVEL SECURITY;

--
-- Name: student_preferences; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.student_preferences ENABLE ROW LEVEL SECURITY;

--
-- Name: students; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;

--
-- Name: teachers; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.teachers ENABLE ROW LEVEL SECURITY;

--
-- Name: SCHEMA public; Type: ACL; Schema: -; Owner: -
--

GRANT USAGE ON SCHEMA public TO postgres;
GRANT USAGE ON SCHEMA public TO anon;
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT USAGE ON SCHEMA public TO service_role;


--
-- Name: FUNCTION ajustar_asignacion(p_estudiante bigint, p_oferta bigint, p_motivo text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.ajustar_asignacion(p_estudiante bigint, p_oferta bigint, p_motivo text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.ajustar_asignacion(p_estudiante bigint, p_oferta bigint, p_motivo text) TO authenticated;
GRANT ALL ON FUNCTION public.ajustar_asignacion(p_estudiante bigint, p_oferta bigint, p_motivo text) TO service_role;


--
-- Name: FUNCTION aprobar_propuesta(p_corrida bigint); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.aprobar_propuesta(p_corrida bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION public.aprobar_propuesta(p_corrida bigint) TO authenticated;
GRANT ALL ON FUNCTION public.aprobar_propuesta(p_corrida bigint) TO service_role;


--
-- Name: FUNCTION crear_oferta(p_nombre text, p_linea text, p_eje text, p_grados text[], p_docente bigint, p_cupo integer, p_activa boolean); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.crear_oferta(p_nombre text, p_linea text, p_eje text, p_grados text[], p_docente bigint, p_cupo integer, p_activa boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.crear_oferta(p_nombre text, p_linea text, p_eje text, p_grados text[], p_docente bigint, p_cupo integer, p_activa boolean) TO authenticated;
GRANT ALL ON FUNCTION public.crear_oferta(p_nombre text, p_linea text, p_eje text, p_grados text[], p_docente bigint, p_cupo integer, p_activa boolean) TO service_role;


--
-- Name: FUNCTION cuentas_coordinacion(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.cuentas_coordinacion() FROM PUBLIC;
GRANT ALL ON FUNCTION public.cuentas_coordinacion() TO authenticated;
GRANT ALL ON FUNCTION public.cuentas_coordinacion() TO service_role;


--
-- Name: FUNCTION es_coordinacion(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.es_coordinacion() FROM PUBLIC;
GRANT ALL ON FUNCTION public.es_coordinacion() TO authenticated;
GRANT ALL ON FUNCTION public.es_coordinacion() TO service_role;


--
-- Name: FUNCTION es_docente(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.es_docente() FROM PUBLIC;
GRANT ALL ON FUNCTION public.es_docente() TO authenticated;
GRANT ALL ON FUNCTION public.es_docente() TO service_role;


--
-- Name: FUNCTION es_estudiante(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.es_estudiante() FROM PUBLIC;
GRANT ALL ON FUNCTION public.es_estudiante() TO authenticated;
GRANT ALL ON FUNCTION public.es_estudiante() TO service_role;


--
-- Name: FUNCTION guardar_mis_preferencias(p_ofertas bigint[]); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.guardar_mis_preferencias(p_ofertas bigint[]) FROM PUBLIC;
GRANT ALL ON FUNCTION public.guardar_mis_preferencias(p_ofertas bigint[]) TO authenticated;
GRANT ALL ON FUNCTION public.guardar_mis_preferencias(p_ofertas bigint[]) TO service_role;


--
-- Name: FUNCTION guardar_propuesta(p_semilla bigint, p_proporcional boolean, p_asignaciones jsonb); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.guardar_propuesta(p_semilla bigint, p_proporcional boolean, p_asignaciones jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.guardar_propuesta(p_semilla bigint, p_proporcional boolean, p_asignaciones jsonb) TO authenticated;
GRANT ALL ON FUNCTION public.guardar_propuesta(p_semilla bigint, p_proporcional boolean, p_asignaciones jsonb) TO service_role;


--
-- Name: FUNCTION log_assignment_change(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.log_assignment_change() FROM PUBLIC;
GRANT ALL ON FUNCTION public.log_assignment_change() TO service_role;


--
-- Name: FUNCTION log_assignment_run_event(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.log_assignment_run_event() FROM PUBLIC;
GRANT ALL ON FUNCTION public.log_assignment_run_event() TO service_role;


--
-- Name: FUNCTION mi_docente_id(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.mi_docente_id() FROM PUBLIC;
GRANT ALL ON FUNCTION public.mi_docente_id() TO authenticated;
GRANT ALL ON FUNCTION public.mi_docente_id() TO service_role;


--
-- Name: FUNCTION mi_estudiante_id(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.mi_estudiante_id() FROM PUBLIC;
GRANT ALL ON FUNCTION public.mi_estudiante_id() TO authenticated;
GRANT ALL ON FUNCTION public.mi_estudiante_id() TO service_role;


--
-- Name: FUNCTION mi_oferta(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.mi_oferta() FROM PUBLIC;
GRANT ALL ON FUNCTION public.mi_oferta() TO authenticated;
GRANT ALL ON FUNCTION public.mi_oferta() TO service_role;


--
-- Name: FUNCTION mis_centros_docente(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.mis_centros_docente() FROM PUBLIC;
GRANT ALL ON FUNCTION public.mis_centros_docente() TO authenticated;
GRANT ALL ON FUNCTION public.mis_centros_docente() TO service_role;


--
-- Name: FUNCTION mis_estudiantes_docente(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.mis_estudiantes_docente() FROM PUBLIC;
GRANT ALL ON FUNCTION public.mis_estudiantes_docente() TO authenticated;
GRANT ALL ON FUNCTION public.mis_estudiantes_docente() TO service_role;


--
-- Name: FUNCTION puedo_inscribirme(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.puedo_inscribirme() FROM PUBLIC;
GRANT ALL ON FUNCTION public.puedo_inscribirme() TO authenticated;
GRANT ALL ON FUNCTION public.puedo_inscribirme() TO service_role;


--
-- Name: FUNCTION reabrir_propuesta(p_corrida bigint, p_motivo text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.reabrir_propuesta(p_corrida bigint, p_motivo text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.reabrir_propuesta(p_corrida bigint, p_motivo text) TO authenticated;
GRANT ALL ON FUNCTION public.reabrir_propuesta(p_corrida bigint, p_motivo text) TO service_role;


--
-- Name: FUNCTION validate_assignment_active_offering(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.validate_assignment_active_offering() FROM PUBLIC;
GRANT ALL ON FUNCTION public.validate_assignment_active_offering() TO service_role;


--
-- Name: FUNCTION validate_assignment_capacity(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.validate_assignment_capacity() FROM PUBLIC;
GRANT ALL ON FUNCTION public.validate_assignment_capacity() TO service_role;


--
-- Name: FUNCTION validate_assignment_grade(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.validate_assignment_grade() FROM PUBLIC;
GRANT ALL ON FUNCTION public.validate_assignment_grade() TO service_role;


--
-- Name: FUNCTION validate_offering_update(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.validate_offering_update() FROM PUBLIC;
GRANT ALL ON FUNCTION public.validate_offering_update() TO service_role;


--
-- Name: FUNCTION validate_student_preference(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.validate_student_preference() FROM PUBLIC;
GRANT ALL ON FUNCTION public.validate_student_preference() TO service_role;


--
-- Name: TABLE assignment_history; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.assignment_history TO authenticated;
GRANT ALL ON TABLE public.assignment_history TO service_role;


--
-- Name: SEQUENCE assignment_history_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.assignment_history_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.assignment_history_id_seq TO service_role;


--
-- Name: TABLE assignment_run_events; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.assignment_run_events TO service_role;
GRANT SELECT ON TABLE public.assignment_run_events TO authenticated;


--
-- Name: SEQUENCE assignment_run_events_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.assignment_run_events_id_seq TO anon;
GRANT ALL ON SEQUENCE public.assignment_run_events_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.assignment_run_events_id_seq TO service_role;


--
-- Name: TABLE assignment_runs; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.assignment_runs TO authenticated;
GRANT ALL ON TABLE public.assignment_runs TO service_role;


--
-- Name: SEQUENCE assignment_runs_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.assignment_runs_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.assignment_runs_id_seq TO service_role;


--
-- Name: TABLE assignments; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.assignments TO authenticated;
GRANT ALL ON TABLE public.assignments TO service_role;


--
-- Name: SEQUENCE assignments_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.assignments_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.assignments_id_seq TO service_role;


--
-- Name: TABLE center_offerings; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.center_offerings TO authenticated;
GRANT ALL ON TABLE public.center_offerings TO service_role;


--
-- Name: SEQUENCE center_offerings_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.center_offerings_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.center_offerings_id_seq TO service_role;


--
-- Name: TABLE interest_centers; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.interest_centers TO authenticated;
GRANT ALL ON TABLE public.interest_centers TO service_role;


--
-- Name: SEQUENCE interest_centers_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.interest_centers_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.interest_centers_id_seq TO service_role;


--
-- Name: TABLE offering_grades; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.offering_grades TO authenticated;
GRANT ALL ON TABLE public.offering_grades TO service_role;


--
-- Name: SEQUENCE offering_grades_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.offering_grades_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.offering_grades_id_seq TO service_role;


--
-- Name: TABLE school_years; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.school_years TO authenticated;
GRANT ALL ON TABLE public.school_years TO service_role;


--
-- Name: SEQUENCE school_years_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.school_years_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.school_years_id_seq TO service_role;


--
-- Name: TABLE student_preferences; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.student_preferences TO authenticated;
GRANT ALL ON TABLE public.student_preferences TO service_role;


--
-- Name: SEQUENCE student_preferences_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.student_preferences_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.student_preferences_id_seq TO service_role;


--
-- Name: TABLE students; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.students TO authenticated;
GRANT ALL ON TABLE public.students TO service_role;


--
-- Name: SEQUENCE students_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.students_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.students_id_seq TO service_role;


--
-- Name: TABLE teachers; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON TABLE public.teachers TO authenticated;
GRANT ALL ON TABLE public.teachers TO service_role;


--
-- Name: SEQUENCE teachers_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT ALL ON SEQUENCE public.teachers_id_seq TO authenticated;
GRANT ALL ON SEQUENCE public.teachers_id_seq TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR SEQUENCES; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR SEQUENCES; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON SEQUENCES TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON SEQUENCES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON SEQUENCES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR FUNCTIONS; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON FUNCTIONS TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR FUNCTIONS; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON FUNCTIONS TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON FUNCTIONS TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON FUNCTIONS TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR TABLES; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO service_role;


--
-- Name: DEFAULT PRIVILEGES FOR TABLES; Type: DEFAULT ACL; Schema: public; Owner: -
--

ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO postgres;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO anon;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO service_role;


--
-- PostgreSQL database dump complete
--

\unrestrict I88DHWDFCStNkgdl9E9Ix3r0SveFHpOQ2nMSsYq8T3ie30gzHYB8o4wOoDcTsDG

