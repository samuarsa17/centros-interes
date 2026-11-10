-- Las funciones de trigger no deben poder llamarse directamente desde la API.
-- Los triggers siguen funcionando: PostgreSQL no revisa este permiso al dispararlos.
revoke execute on function public.log_assignment_change() from public, anon, authenticated;
revoke execute on function public.validate_student_preference() from public, anon, authenticated;
