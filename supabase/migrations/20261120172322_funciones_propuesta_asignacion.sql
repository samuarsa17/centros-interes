-- Funciones para guardar, ajustar, aprobar y reabrir la propuesta de asignación.
-- Todas corren con los permisos de quien las usa (security invoker) y exigen coordinación con aal2.

-- Parte 1: registrar las reaperturas (ya aplicada desde el editor; "if not exists" la hace segura)
alter table public.assignment_runs
  add column if not exists reopened_at timestamptz,
  add column if not exists reopened_by uuid references auth.users(id),
  add column if not exists reopen_reason text;

-- Parte 2: guardar la propuesta ("todo o nada")
create function public.guardar_propuesta(p_semilla bigint, p_proporcional boolean, p_asignaciones jsonb)
returns bigint language plpgsql security invoker set search_path = '' as $$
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

-- Parte 3: ajustar un estudiante (el historial lo escribe el trigger log_assignment_change)
create function public.ajustar_asignacion(p_estudiante bigint, p_oferta bigint, p_motivo text)
returns void language plpgsql security invoker set search_path = '' as $$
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

-- Parte 4: aprobar la propuesta (solo la más reciente en borrador)
create function public.aprobar_propuesta(p_corrida bigint)
returns void language plpgsql security invoker set search_path = '' as $$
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

-- Parte 5: reabrir la propuesta
create function public.reabrir_propuesta(p_corrida bigint, p_motivo text)
returns void language plpgsql security invoker set search_path = '' as $$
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

-- Parte 6: permisos
revoke execute on function public.guardar_propuesta(bigint, boolean, jsonb),
  public.ajustar_asignacion(bigint, bigint, text), public.aprobar_propuesta(bigint),
  public.reabrir_propuesta(bigint, text) from public, anon;
grant execute on function public.guardar_propuesta(bigint, boolean, jsonb),
  public.ajustar_asignacion(bigint, bigint, text), public.aprobar_propuesta(bigint),
  public.reabrir_propuesta(bigint, text) to authenticated;
