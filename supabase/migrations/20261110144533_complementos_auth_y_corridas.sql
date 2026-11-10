-- Parte 1: vínculo estudiante ↔ cuenta
alter table public.students
  add column auth_user_id uuid unique
    references auth.users(id) on delete set null;

-- Parte 2: fechas de inscripción (vacías = inscripción cerrada)
alter table public.school_years
  add column enrollment_opens_at timestamptz,
  add column enrollment_closes_at timestamptz,
  add constraint school_years_fechas_inscripcion
    check (enrollment_opens_at is null or enrollment_closes_at is null
           or enrollment_closes_at > enrollment_opens_at);

-- Parte 3: corridas de asignación (borrador / aprobada, semilla, responsables)
create table public.assignment_runs (
  id bigint generated always as identity primary key,
  school_year_id bigint not null references public.school_years(id),
  seed bigint not null,
  proportional_by_group boolean not null default true,
  status text not null default 'draft' check (status in ('draft', 'approved')),
  created_by uuid default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  approved_by uuid references auth.users(id),
  approved_at timestamptz,
  check ((status = 'approved') = (approved_at is not null))
);
alter table public.assignment_runs enable row level security;

create unique index assignment_runs_una_aprobada
  on public.assignment_runs (school_year_id) where status = 'approved';

-- Parte 4: corrida y origen de cada asignación
alter table public.assignments
  add column run_id bigint references public.assignment_runs(id),
  add column origin text check (origin in ('algorithm', 'preschool', 'manual'));

-- Parte 5: historial automático de cambios
alter table public.assignment_history
  add column student_id bigint references public.students(id),
  add column changed_by uuid default auth.uid() references auth.users(id),
  alter column assignment_id drop not null;

alter table public.assignment_history
  drop constraint assignment_history_assignment_id_fkey,
  add constraint assignment_history_assignment_id_fkey
    foreign key (assignment_id) references public.assignments(id) on delete set null;

create function public.log_assignment_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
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

create trigger log_assignment_change
after update on public.assignments
for each row execute function public.log_assignment_change();

-- Parte 6: corrección de search_path en funciones antiguas
alter function public.validate_assignment_grade() set search_path = public;
alter function public.validate_assignment_capacity() set search_path = public;
