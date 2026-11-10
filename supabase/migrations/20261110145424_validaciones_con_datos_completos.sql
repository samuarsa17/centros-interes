-- Las validaciones de grado y cupo revisan siempre los datos completos,
-- sin depender de lo que pueda ver (por RLS) quien hace el cambio.
alter function public.validate_assignment_grade() security definer;
alter function public.validate_assignment_capacity() security definer;

revoke execute on function public.validate_assignment_grade() from public, anon, authenticated;
revoke execute on function public.validate_assignment_capacity() from public, anon, authenticated;
