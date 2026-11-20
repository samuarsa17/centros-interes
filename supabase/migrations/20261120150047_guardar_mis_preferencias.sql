-- Guarda las preferencias del estudiante con sesión abierta, "todo o nada".
-- Corre con los permisos del estudiante (security invoker): aplican las políticas RLS
-- (solo sus filas, solo con la inscripción abierta) y el trigger de validación de grado.
create function public.guardar_mis_preferencias(p_ofertas bigint[])
returns void language plpgsql security invoker set search_path = '' as $$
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

revoke execute on function public.guardar_mis_preferencias(bigint[]) from public, anon;
grant execute on function public.guardar_mis_preferencias(bigint[]) to authenticated;
