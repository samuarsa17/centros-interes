-- Reglas que la base de datos hace cumplir aunque la aplicación falle:
-- solo se asigna a centros activos; al editar la oferta, el cupo no baja de los asignados,
-- no se desactiva un centro con asignados y un centro activo debe tener docente.
-- (Se había ejecutado antes desde el editor SQL; esta migración la registra de forma idempotente.)

create or replace function public.validate_assignment_active_offering()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'assigned' and not exists (
    select 1 from public.center_offerings where id = new.offering_id and is_active
  ) then
    raise exception 'Este Centro de Interés no está activo.';
  end if;
  return new;
end;
$$;

drop trigger if exists check_assignment_active_offering on public.assignments;
create trigger check_assignment_active_offering
before insert or update on public.assignments
for each row execute function public.validate_assignment_active_offering();

create or replace function public.validate_offering_update()
returns trigger language plpgsql security definer set search_path = '' as $$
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

drop trigger if exists check_offering_update on public.center_offerings;
create trigger check_offering_update
before update on public.center_offerings
for each row execute function public.validate_offering_update();

revoke execute on function public.validate_assignment_active_offering(),
  public.validate_offering_update() from public, anon, authenticated;
