# Manual de operación y copia de seguridad · Centros de Interés

**Para:** la persona técnica que mantenga la aplicación en el colegio, o que tenga que recuperarla si algo falla.
**Versión:** 11 de diciembre de 2026.

Este manual explica dónde funciona cada parte, cómo hacer y restaurar una copia de seguridad y cómo recuperar el
servicio. Para usar la aplicación, ver el [manual de usuario](manual-de-usuario.md). Para entender el código, ver la
[explicación del código](explicacion-del-codigo.md).

## 1. Dónde funciona cada parte

| Parte | Servicio | Quién tiene acceso |
|---|---|---|
| Página web | **Cloudflare Pages**, proyecto `centros-interes-sfa`, en https://centros-interes-sfa.pages.dev | Cuenta de Cloudflare del practicante (se publica sola desde GitHub) |
| Código fuente | **GitHub**, repositorio privado `samuarsa17/centros-interes`, rama `main`. También se entrega en un archivo `.zip`. | Cuenta del practicante |
| Base de datos, cuentas y funciones del servidor | **Supabase**, proyecto «Centros-Interes», organización «IE San Francisco de Asís», región us-east-1, PostgreSQL 17 | **Dueña:** la cuenta institucional del colegio. **Administrador:** el practicante. |

Cada cambio que llega a la rama `main` de GitHub se publica solo en Cloudflare en uno o dos minutos. Si el repositorio
o la cuenta de GitHub dejan de existir, el sitio sigue funcionando con la última versión publicada, pero no se pueden
publicar cambios: habría que subir el código del `.zip` a un repositorio nuevo y volver a conectar Cloudflare Pages
(sección 5.4).

### Configuración que hay que conocer

- **Variables de Cloudflare Pages** (Settings → Variables and Secrets):
  - `VITE_SUPABASE_URL`: la dirección del proyecto de Supabase;
  - `VITE_SUPABASE_PUBLISHABLE_KEY`: la clave **publicable**;
  - `NODE_VERSION=22`.

  Nunca se pone ahí la clave secreta (`sb_secret_…` o `service_role`).
- **Edge Functions** (funciones del servidor en Supabase): `crear-cuentas`, `restablecer-contrasena` y
  `cuentas-docentes`. Todas tienen `verify_jwt = true` (en `supabase/config.toml`).
- **Secreto de las funciones** `ORIGENES_PERMITIDOS`: las direcciones desde las que se pueden crear cuentas.
  - Hoy es `http://localhost:5173,https://centros-interes-sfa.pages.dev`.
  - El comando que lo cambia **reemplaza** la lista: hay que escribir siempre todas las direcciones.
- **Supabase → Authentication:**
  - registro público (*sign-up*) desactivado;
  - requisitos de contraseña: minúsculas, mayúsculas y dígitos, mínimo 8 caracteres;
  - verificación en dos pasos por app (TOTP) habilitada.

## 2. Qué se respalda

| Qué | Dónde está | Cómo se respalda |
|---|---|---|
| Código de la aplicación y de las funciones del servidor | GitHub y el `.zip` de entrega | Ya está versionado. Guardar el `.zip` de cada entrega. |
| Estructura de la base: tablas, reglas, funciones, triggers, políticas RLS y permisos | Supabase | Script de copia (`esquema.sql`). Hay una foto en `supabase/esquema/`. |
| Datos: oferta, docentes, estudiantes, preferencias, asignaciones, historiales | Supabase | Script de copia (`datos.sql`) |
| Cuentas de inicio de sesión y su verificación en dos pasos | Supabase (esquema `auth`) | Script de copia (`datos.sql`). Las contraseñas van solo como huella cifrada. |
| Configuración de los servicios | Paneles de Cloudflare y Supabase | Está anotada en la sección 1. Las claves no se copian: se vuelven a sacar del panel. |

## 3. Cómo hacer una copia de seguridad

**Cada cuánto:** antes de importar los estudiantes de un año nuevo, después de aprobar la asignación y antes de
cualquier cambio grande en la base. Como mínimo, una vez por período escolar.

**Dónde guardarla:** en una carpeta **fuera** del repositorio y en un medio privado del colegio (disco externo o una
unidad institucional con acceso restringido). La copia contiene datos personales de menores (Ley 1581 de 2012): nunca
se sube a GitHub ni se comparte por canales públicos.

### 3.1 Con el script del proyecto (recomendado)

**Requisitos (una sola vez):**

1. Un Mac con [Postgres.app](https://postgresapp.com) en la carpeta Aplicaciones. Trae `pg_dump` y `psql`. Sirve
   cualquier versión con PostgreSQL 17 o más reciente. En Windows o Linux se instala PostgreSQL 17+ y se ajusta la
   ruta de `pg_dump` en el script.
2. La **contraseña de la base de datos**: Supabase → Project Settings → Database. Si nadie la recuerda, se cambia ahí
   mismo con *Reset database password*. La aplicación no usa esa contraseña, así que cambiarla no la afecta.

**Pasos:**

1. Abrir la Terminal en la carpeta del proyecto (la que tiene `package.json`).
2. Ejecutar:
   ```bash
   bash scripts/copia-de-seguridad.sh
   ```
3. Si no hay archivo `.env.local`, el script pide el identificador del proyecto (Supabase → Project Settings →
   General → Project ID).
4. Escribir la contraseña de la base cuando la pida. No se ve al escribirla y no se guarda en ningún archivo.
5. Al final dice **«Copia lista en: …»**. Por defecto la carpeta es `~/centros-interes-respaldos/<fecha y hora>/`.
   Para guardarla en otra carpeta:
   ```bash
   CARPETA_COPIAS=/Volumes/DiscoExterno/copias bash scripts/copia-de-seguridad.sh
   ```

**Qué queda en la carpeta:**

| Archivo | Contenido |
|---|---|
| `esquema.sql` | Estructura completa del esquema `public`. |
| `datos.sql` | Datos de `public` y de las cuentas (`auth.users`, `auth.identities`, `auth.mfa_factors`). |
| `LEEME.txt` | Fecha, versión de `pg_dump` y cómo restaurar. |
| `SHA256SUMS` | Huellas para comprobar que los archivos no se dañaron. |

El script solo **lee** la base: no cambia nada. Para comprobar una copia:

```bash
cd <carpeta de la copia> && shasum -a 256 -c SHA256SUMS
```

### 3.2 Otras formas

- **CLI de Supabase:**
  - `npx supabase db dump -f esquema.sql` saca la estructura;
  - `npx supabase db dump --data-only -f datos.sql` saca los datos.

  Antes hay que iniciar sesión con `npx supabase login` y enlazar el proyecto.
- **Panel de Supabase** → Database → Backups: según el plan contratado, Supabase guarda copias diarias propias. Son un
  respaldo adicional, no reemplazan la copia propia.

## 4. Cómo restaurar

### 4.1 En un proyecto de Supabase nuevo (pérdida total)

1. **Crear el proyecto** en la organización del colegio: región us-east-1, PostgreSQL 17. Guardar la contraseña de la
   base.
2. **Estructura:** ejecutar `esquema.sql` de la copia más reciente. Si no hay copia, usar
   `supabase/esquema/esquema_2026-12-11.sql`. Se puede hacer desde el SQL Editor o con `psql` 19+:
   ```bash
   psql "<cadena de conexión del proyecto nuevo>" -f esquema.sql
   ```
   - Si sale «schema "public" already exists», cambiar en el archivo `CREATE SCHEMA public;` por
     `CREATE SCHEMA IF NOT EXISTS public;`. Así está la versión de `supabase/esquema/`.
   - **No** ejecutar después las migraciones de `supabase/migrations/`: ya están incluidas en el esquema.
3. **Datos:** con triggers desactivados durante la carga, para que no rechacen ni dupliquen el historial.
   ```bash
   psql "<cadena de conexión>" -c "set session_replication_role = replica" -f datos.sql
   ```
   Si solo se quiere la oferta, sin estudiantes ni cuentas, usar `supabase/esquema/datos_oferta_2026-12-11.sql`.
4. **Funciones del servidor:** desde la carpeta del proyecto, con la CLI de Supabase:
   ```bash
   npx supabase login
   npx supabase link --project-ref <id del proyecto nuevo>
   npx supabase functions deploy crear-cuentas --yes
   npx supabase functions deploy restablecer-contrasena --yes
   npx supabase functions deploy cuentas-docentes --yes
   npx supabase secrets set ORIGENES_PERMITIDOS=http://localhost:5173,https://centros-interes-sfa.pages.dev --yes
   ```
5. **Authentication** en el panel del proyecto nuevo:
   - desactivar el registro público;
   - poner los requisitos de contraseña de la sección 1;
   - activar MFA (TOTP).
6. **Cloudflare Pages:** cambiar `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` por las del proyecto nuevo
   (Project Settings → API) y volver a publicar (Deployments → *Retry deployment*).
7. **Comprobar:**
   - entrar con una cuenta de coordinación y ver la Oferta;
   - entrar con un estudiante de prueba;
   - descargar un reporte.

**Prueba realizada (11 dic 2026):** la estructura y los datos de la oferta de `supabase/esquema/` se restauraron en un
PostgreSQL vacío. Quedaron 11 tablas con RLS, 17 políticas, 7 triggers, 23 funciones y la oferta completa, y los
permisos por rol se comportaron igual que en Supabase. El detalle está en
[`supabase/esquema/LEEME.md`](../supabase/esquema/LEEME.md).

### 4.2 Recuperar solo algunos datos

Si se borró algo por error pero la base funciona, no hay que restaurar todo:

1. Restaurar la copia en un proyecto **aparte**.
2. Copiar desde ahí solo las filas necesarias.

Antes de tocar la base real, hacer una copia nueva.

## 5. Recuperar el servicio: problemas frecuentes

### 5.1 La página no abre

1. Revisar el estado de Cloudflare: https://www.cloudflarestatus.com.
2. En Cloudflare → Workers & Pages → `centros-interes-sfa` → Deployments, ver si el último despliegue falló.
3. Si falló, abrir el registro (*View details*) y volver a publicar el último despliegue correcto: menú «…» →
   *Rollback to this deployment*.

### 5.2 La página abre pero nadie puede entrar

1. Revisar en el panel de Supabase que el proyecto esté **activo**. Si aparece pausado, pulsar *Restore project*.
2. Revisar el estado de Supabase: https://status.supabase.com.
3. Revisar que las variables de Cloudflare apunten al proyecto correcto (sección 1).

### 5.3 «Crear cuentas» no funciona

- Debe hacerse desde https://centros-interes-sfa.pages.dev o desde `http://localhost:5173`. Las otras direcciones,
  como las vistas previas de Cloudflare, se rechazan a propósito (secreto `ORIGENES_PERMITIDOS`).
- Si sale «Supabase rechazó la contraseña por no cumplir los requisitos», revisar Authentication → Password
  requirements (sección 1).
- Ver los registros de la función: Supabase → Edge Functions → la función → Logs.

### 5.4 Cambiar el repositorio de GitHub

1. Crear el repositorio nuevo (privado) y subir el contenido del `.zip`.
2. En Cloudflare → `centros-interes-sfa` → Settings → Builds, desconectar el repositorio anterior y conectar el
   nuevo, con la rama `main`, el comando `npm run build` y la carpeta `dist`.
3. Revisar que sigan las tres variables de la sección 1.

### 5.5 Crear una cuenta de coordinación

Las cuentas de coordinación **no** se crean desde la aplicación:

1. Supabase → Authentication → Users → *Add user* → *Create new user*. Escribir el correo y una contraseña segura, y
   marcar *Auto Confirm User*.
2. En el SQL Editor, darle el rol. Cambiar el correo por el de la cuenta:
   ```sql
   update auth.users
      set raw_app_meta_data = raw_app_meta_data || '{"rol": "coordinacion"}'
    where email = 'correo@bucaramanga.edu.co';
   ```
3. Al entrar por primera vez, la aplicación le pide activar la verificación en dos pasos.

### 5.6 Coordinación perdió el celular de la verificación en dos pasos

Otra persona de coordinación, o el administrador de Supabase, borra el factor de esa cuenta en el SQL Editor:

```sql
delete from auth.mfa_factors
 where user_id = (select id from auth.users where email = 'correo@bucaramanga.edu.co');
```

Al volver a entrar, la aplicación le pide activar la verificación con el celular nuevo. La cuenta dueña del panel de
Supabase también debe tener activada su propia verificación en dos pasos, con un celular de respaldo:
https://supabase.com/dashboard/account/security. Supabase no da códigos de recuperación.

## 6. Lo que nunca se debe hacer

- Ejecutar `supabase db push` o `supabase db reset` contra el proyecto real. El primero intentaría aplicar otra vez
  migraciones ya aplicadas; el segundo **borra todos los datos**.
- Poner la clave secreta (`sb_secret_…` / `service_role`) en Cloudflare, en el código o en el `.zip`.
- Crear políticas RLS públicas o activar el registro público.
- Guardar copias de seguridad o reportes en el repositorio de código.
- Probar con datos reales de estudiantes. Para practicar está `ejemplos/estudiantes_prueba.xlsx`, con datos ficticios.
