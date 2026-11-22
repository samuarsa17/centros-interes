create or replace function public.cuentas_coordinacion()
returns table (id uuid, correo text)
language sql stable security definer set search_path = ''
as $$
  select u.id, u.email::text
  from auth.users u
  where (select public.es_coordinacion())
    and u.raw_app_meta_data ->> 'rol' = 'coordinacion';
$$;

revoke execute on function public.cuentas_coordinacion() from public, anon;
grant execute on function public.cuentas_coordinacion() to authenticated;
