-- Historial completo de la propuesta de asignación ("libro de actas").
-- Cada vez que una propuesta se genera, se aprueba o se reabre, la base de datos
-- escribe automáticamente una línea. Nadie puede escribir, modificar ni borrar líneas
-- a mano; solo coordinación (con verificación en dos pasos) puede leerlas.

create table if not exists public.assignment_run_events (
  id             bigint generated always as identity primary key,
  run_id         bigint references public.assignment_runs(id) on delete set null,
  school_year_id bigint not null references public.school_years(id),
  event          text   not null check (event in ('generada', 'aprobada', 'reabierta')),
  reason         text,
  created_by     uuid,
  created_at     timestamptz not null default now()
);

create index if not exists assignment_run_events_run_idx  on public.assignment_run_events (run_id);
create index if not exists assignment_run_events_year_idx on public.assignment_run_events (school_year_id, created_at);

alter table public.assignment_run_events enable row level security;

revoke all on table public.assignment_run_events from public, anon, authenticated;
grant select on table public.assignment_run_events to authenticated;

drop policy if exists "Coordinacion lee el historial de propuestas" on public.assignment_run_events;
create policy "Coordinacion lee el historial de propuestas"
  on public.assignment_run_events
  for select to authenticated
  using (public.es_coordinacion());

-- Vigilante: anota los eventos de assignment_runs.
create or replace function public.log_assignment_run_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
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

revoke execute on function public.log_assignment_run_event() from public, anon, authenticated;

drop trigger if exists log_assignment_run_event on public.assignment_runs;
create trigger log_assignment_run_event
  after insert or update of status on public.assignment_runs
  for each row execute function public.log_assignment_run_event();

-- Recupera lo que ya se sabe de las propuestas existentes (la fecha de la
-- aprobación anterior a la reapertura ya no existe, por eso no se puede recuperar).
insert into public.assignment_run_events (run_id, school_year_id, event, created_by, created_at)
select r.id, r.school_year_id, 'generada', r.created_by, r.created_at
from public.assignment_runs r
where not exists (select 1 from public.assignment_run_events e where e.run_id = r.id and e.event = 'generada');

insert into public.assignment_run_events (run_id, school_year_id, event, created_by, created_at)
select r.id, r.school_year_id, 'aprobada', r.approved_by, r.approved_at
from public.assignment_runs r
where r.status = 'approved' and r.approved_at is not null
  and not exists (select 1 from public.assignment_run_events e where e.run_id = r.id and e.event = 'aprobada');

insert into public.assignment_run_events (run_id, school_year_id, event, reason, created_by, created_at)
select r.id, r.school_year_id, 'reabierta', r.reopen_reason, r.reopened_by, r.reopened_at
from public.assignment_runs r
where r.reopened_at is not null
  and not exists (select 1 from public.assignment_run_events e where e.run_id = r.id and e.event = 'reabierta');
