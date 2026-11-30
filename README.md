# Centros de Interés — I.E. San Francisco de Asís

Aplicación web para la inscripción y asignación de estudiantes a los Centros de Interés.
Práctica de Tecnología en Desarrollo de Software (UNAB).

Publicada en **https://centros-interes-sfa.pages.dev** (Cloudflare Pages, se actualiza sola con cada cambio en `main`).
Los datos viven en **Supabase** (PostgreSQL + Auth), protegidos con políticas RLS.

La explicación completa del código está en [`docs/explicacion-del-codigo.md`](docs/explicacion-del-codigo.md).

## Cómo ejecutarlo en tu computador

Requisitos: [Node.js](https://nodejs.org) 22 o superior y un archivo `.env.local` con
`VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` (solo la clave **publicable**; nunca la secreta).

```bash
npm install      # instala las dependencias (solo la primera vez)
npm run dev      # abre la app en http://localhost:5173 (inicio de sesión real)
npm test         # pruebas automáticas
npm run build    # revisa tipos y genera la versión para publicar en dist/
```

Para probar la importación usa `ejemplos/estudiantes_prueba.xlsx` (datos ficticios): tiene 56 filas correctas y
3 con errores a propósito. `npm run simulacion` repite la simulación de la proyección 2027 con datos ficticios
(`docs/simulacion_2027.md`).

## Organización del código

```
src/
  pages/                Pantallas (nunca hablan con Supabase directamente)
  data/                 Capa de datos: la única parte que usa Supabase
  lib/                  Reglas puras (algoritmo, validaciones, reportes) con sus pruebas
  types.ts              Tipos de datos (reflejan las tablas de Supabase)
supabase/
  migrations/           Cambios a la base de datos (ya aplicados)
  functions/            Edge Functions: crear cuentas y restablecer contraseñas
scripts/                Simulación 2027 y pruebas contra Supabase
```

## Reglas de privacidad

- El estudiante **no ve** al docente líder, el cupo ni su asignación.
- El estudiante solo ve centros **activos** y **autorizados para su grado**.
- Preescolar no selecciona: ve un mensaje de que su docente asigna el centro.
- El inicio de sesión responde lo mismo si el código no existe o si la contraseña es incorrecta.
- Coordinación entra siempre con verificación en dos pasos.
- No hay datos reales de estudiantes en el código ni en las pruebas.

## Nota sobre dependencias

Se usa **ExcelJS** para leer y escribir Excel. `npm audit` reporta avisos moderados en librerías internas
de ExcelJS que solo se usan en servidores Node (manejo de archivos comprimidos en disco); no afectan al
navegador. La versión de SheetJS (`xlsx`) publicada en npm tiene vulnerabilidades sin corregir, por eso no se usa.
