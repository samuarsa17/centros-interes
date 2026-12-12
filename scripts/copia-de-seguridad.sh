#!/bin/bash
# Copia de seguridad de la base de datos de Centros de Interés (Supabase, PostgreSQL 17).
# Uso (en la Terminal, desde la carpeta del proyecto):   bash scripts/copia-de-seguridad.sh
# Instrucciones completas: docs/manual-de-operacion.md
#
# - Necesita Postgres.app (https://postgresapp.com) en la carpeta Aplicaciones: trae pg_dump.
# - Pide la contraseña de la base de datos sin mostrarla y NO la guarda en ningún archivo.
# - Solo LEE la base de datos: no cambia nada.
# - La copia queda en ~/centros-interes-respaldos/<fecha y hora>/ (FUERA del repositorio; otra carpeta con
#   CARPETA_COPIAS=/ruta bash scripts/copia-de-seguridad.sh):
#     1. esquema.sql   estructura completa del esquema public: tablas, restricciones, índices, funciones,
#                      triggers, políticas RLS y permisos (incluye las 9 tablas que no están en el repositorio).
#     2. datos.sql     datos del esquema public y de las cuentas (auth.users, auth.identities, auth.mfa_factors).
#     3. LEEME.txt     qué contiene la copia, con qué versión se hizo y cómo restaurarla.
#     4. SHA256SUMS    huellas para comprobar que los archivos no se dañaron.
# Contiene datos personales de estudiantes (menores de edad, Ley 1581 de 2012): guárdala en un lugar seguro.

set -euo pipefail

BASE="${CARPETA_COPIAS:-$HOME/centros-interes-respaldos}"

# Identificador del proyecto de Supabase: se toma de VITE_SUPABASE_URL en .env.local (https://<id>.supabase.co);
# si no está, se pide. No se escribe en este archivo para no publicarlo en el repositorio.
PROYECTO="${SUPABASE_PROYECTO:-}"
if [ -z "$PROYECTO" ] && [ -f .env.local ]; then
  PROYECTO=$(grep -E '^VITE_SUPABASE_URL=' .env.local | sed -E 's#.*https://([a-z0-9]+)\.supabase\.co.*#\1#')
fi
if [ -z "$PROYECTO" ]; then
  read -r -p "Identificador del proyecto de Supabase (Project Settings → General → Project ID): " PROYECTO
fi

BIN=""
for candidato in /Applications/Postgres.app/Contents/Versions/latest/bin /Applications/Postgres.app/Contents/Versions/*/bin; do
  if [ -x "$candidato/pg_dump" ]; then BIN="$candidato"; break; fi
done
if [ -z "$BIN" ]; then
  echo "No encontré pg_dump. Instala Postgres.app desde https://postgresapp.com y arrástrala a Aplicaciones."
  exit 1
fi
VERSION=$("$BIN/pg_dump" --version)
MAYOR=$(echo "$VERSION" | grep -oE '[0-9]+' | head -1)
if [ "$MAYOR" -lt 17 ]; then
  echo "pg_dump es la versión $MAYOR y la base es PostgreSQL 17. Instala una versión de Postgres.app con PostgreSQL 17 o más reciente."
  exit 1
fi
echo "Usando $VERSION"

echo
echo "Escribe la contraseña de la base de datos (Supabase → Project Settings → Database). No se verá al escribirla."
read -r -s -p "Contraseña: " CLAVE
echo
export PGPASSWORD="$CLAVE"
unset CLAVE
trap 'unset PGPASSWORD' EXIT
export PGSSLMODE=require
export PGCONNECT_TIMEOUT=10

# Conexión por el "session pooler" de Supabase (funciona con internet IPv4). Se prueban las dos direcciones posibles
# de la región us-east-1 y, al final, la conexión directa.
HOST=""; USUARIO=""
for intento in "aws-0-us-east-1.pooler.supabase.com postgres.$PROYECTO" \
               "aws-1-us-east-1.pooler.supabase.com postgres.$PROYECTO" \
               "db.$PROYECTO.supabase.co postgres"; do
  set -- $intento
  if "$BIN/psql" -h "$1" -p 5432 -U "$2" -d postgres -Atqc "select 1" >/dev/null 2>&1; then
    HOST="$1"; USUARIO="$2"; break
  fi
done
if [ -z "$HOST" ]; then
  echo "No se pudo conectar. Revisa la contraseña y tu internet. Si la olvidaste, cámbiala en"
  echo "Supabase → Project Settings → Database → Reset database password (la app no usa esa contraseña)."
  exit 1
fi
echo "Conectado a $HOST"

CARPETA="$BASE/$(date +%Y-%m-%d_%H%M)"
mkdir -p "$CARPETA"
chmod 700 "$BASE" "$CARPETA"
CONEXION=(-h "$HOST" -p 5432 -U "$USUARIO" -d postgres)

echo "1/2 Estructura del esquema public…"
"$BIN/pg_dump" "${CONEXION[@]}" --schema-only --schema=public --no-owner -f "$CARPETA/esquema.sql"

echo "2/2 Datos (public y cuentas)…"
# Ojo: con -t, pg_dump ignora --schema; por eso las tablas de la app se piden con el patrón 'public.*'.
"$BIN/pg_dump" "${CONEXION[@]}" --data-only \
  -t 'public.*' -t auth.users -t auth.identities -t auth.mfa_factors -f "$CARPETA/datos.sql"

cat > "$CARPETA/LEEME.txt" <<EOF
Copia de seguridad · Centros de Interés · I.E. San Francisco de Asís
Fecha: $(date '+%Y-%m-%d %H:%M') (hora del computador)
Proyecto Supabase: Centros-Interes · PostgreSQL 17 · hecha con: $VERSION

esquema.sql  Estructura del esquema public: tablas, restricciones, índices, secuencias, funciones, triggers,
             políticas RLS y permisos. Incluye las 9 tablas iniciales, que no están en el repositorio.
datos.sql    Datos del esquema public y de las cuentas de inicio de sesión (auth.users, auth.identities,
             auth.mfa_factors). Las contraseñas están solo como huella cifrada (no se pueden leer).
SHA256SUMS   Huellas de los archivos: "shasum -a 256 -c SHA256SUMS" comprueba que no se dañaron.

Contiene datos personales de estudiantes (menores de edad, Ley 1581 de 2012). Guárdala en un lugar seguro,
nunca en el repositorio de código ni en canales públicos.

Cómo restaurar en un proyecto de Supabase NUEVO y vacío (lo hace una persona técnica). Usar psql de la misma
versión con que se hizo la copia (ver arriba) o una más reciente: un psql más viejo puede no entender el archivo.
  1. psql "<cadena de conexión del proyecto nuevo>" -f esquema.sql
  2. psql "<cadena de conexión del proyecto nuevo>" -c "set session_replication_role = replica" -f datos.sql
     (session_replication_role evita que los triggers se disparen al cargar los datos).
  3. Volver a publicar las Edge Functions (crear-cuentas, restablecer-contrasena, cuentas-docentes) y configurar
     el secreto ORIGENES_PERMITIDOS, como dice el README del repositorio.
  4. Actualizar VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY en Cloudflare Pages con los del proyecto nuevo.
EOF

( cd "$CARPETA" && shasum -a 256 esquema.sql datos.sql > SHA256SUMS )
chmod 600 "$CARPETA"/*

echo
echo "Copia lista en: $CARPETA"
ls -lh "$CARPETA"
