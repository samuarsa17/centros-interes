# Esquema completo de la base de datos

Las 9 tablas iniciales y dos funciones antiguas (`validate_assignment_grade` y `validate_assignment_capacity`) se
crearon directamente en Supabase, antes de empezar a usar migraciones. Por eso las migraciones de
`supabase/migrations/` solas no alcanzan para reconstruir la base: solo modifican lo que ya existía.

Esta carpeta guarda una **foto completa** de la base, con la que sí se puede reconstruir:

| Archivo | Qué contiene |
|---|---|
| `esquema_2026-12-11.sql` | Estructura completa del esquema `public`: 11 tablas, restricciones, índices, secuencias, 23 funciones, 7 triggers, 17 políticas RLS y permisos. **Ya incluye el efecto de todas las migraciones.** |
| `datos_oferta_2026-12-11.sql` | Datos de la oferta del colegio: año escolar 2027, 23 centros, 20 docentes líderes, 26 ofertas y sus grados. **Sin** estudiantes, preferencias, asignaciones ni cuentas. |

## Cómo se obtuvo

- **Fecha:** 11 de diciembre de 2026, después de la limpieza de datos de prueba.
- **Herramienta:** `pg_dump` 19 (Postgres.app) contra el proyecto de Supabase, con el script de copia de seguridad descrito en
  [`docs/manual-de-operacion.md`](../../docs/manual-de-operacion.md):
  - estructura: `pg_dump --schema-only --schema=public --no-owner`;
  - datos: `pg_dump --data-only`, del que se copiaron solo las tablas de la oferta.
- **Único cambio a mano:** `CREATE SCHEMA public;` pasó a `CREATE SCHEMA IF NOT EXISTS public;`, porque todo proyecto
  nuevo de Supabase ya trae ese esquema.
- Los archivos no tienen claves, contraseñas ni datos de estudiantes. Los nombres de roles que aparecen (`anon`,
  `authenticated`, `service_role`, `supabase_admin`) son los roles estándar que trae todo proyecto de Supabase.

## Orden para reconstruir la base en un proyecto de Supabase nuevo

1. Crear un proyecto vacío en Supabase (región `us-east-1`, PostgreSQL 17).
2. Ejecutar la estructura y luego los datos de la oferta. Se puede hacer de dos formas:
   - desde el **SQL Editor**, pegando cada archivo en ese orden;
   - con `psql` 19 o más reciente, porque el archivo usa `\restrict`, que las versiones viejas no entienden:
     ```bash
     psql "<cadena de conexión del proyecto nuevo>" -f supabase/esquema/esquema_2026-12-11.sql
     psql "<cadena de conexión del proyecto nuevo>" -f supabase/esquema/datos_oferta_2026-12-11.sql
     ```
3. **No** ejecutar las migraciones de `supabase/migrations/`: ya están incluidas en el esquema.
4. Publicar las tres Edge Functions y configurar sus secretos (ver [`docs/manual-de-operacion.md`](../../docs/manual-de-operacion.md)).
5. Crear la primera cuenta de coordinación, con `app_metadata.rol = "coordinacion"` (ver el manual de operación).
6. Poner la dirección y la clave publicable del proyecto nuevo en Cloudflare Pages.

Si se tiene además una copia de seguridad con estudiantes y cuentas, se carga **en lugar** de
`datos_oferta_2026-12-11.sql`. Se carga con `session_replication_role = replica` para que no se disparen los
triggers; está explicado en el manual de operación.

## Prueba de la reconstrucción (11 dic 2026)

Se hizo en un PostgreSQL 19 local y vacío, con los roles estándar de Supabase y un esquema `auth` mínimo (la tabla
`users` y las funciones `uid()` y `jwt()`, que Supabase trae de fábrica):

- Los dos archivos se cargaron sin errores.
- Quedaron 11 tablas, todas con RLS, 17 políticas, 7 triggers y 23 funciones.
- Los datos cargados son 26 ofertas, 23 centros, 20 docentes y 75 grados autorizados, los mismos números que en
  Supabase.
- La seguridad se comportó igual que en Supabase:

  | Quién intenta leer | Resultado |
  |---|---|
  | anónimo, la tabla `students` | «permiso denegado» |
  | con sesión pero sin rol, la oferta | 0 filas |
  | coordinación sin el segundo paso (`aal1`), la oferta | 0 filas |
  | coordinación con el segundo paso (`aal2`), la oferta | 26 filas |
