# Centros de Interés — I.E. San Francisco de Asís

Aplicación web para la inscripción y asignación de estudiantes a los Centros de Interés.
Práctica de Tecnología en Desarrollo de Software (UNAB).

Publicada en **https://centros-interes-sfa.pages.dev** (Cloudflare Pages, se actualiza sola con cada cambio en `main`).
Los datos viven en **Supabase** (PostgreSQL + Auth), protegidos con políticas RLS.

English version: [`README.en.md`](README.en.md).

## Documentación

| Documento | Para qué |
|---|---|
| [`docs/documento-tecnico.md`](docs/documento-tecnico.md) | Documento técnico final: especificación, requisitos funcionales y no funcionales, metodología, resultados, conclusiones y uso de IA. |
| [`docs/manual-de-usuario.md`](docs/manual-de-usuario.md) | Pasos con capturas para estudiantes, docentes y coordinación. |
| [`docs/manual-de-operacion.md`](docs/manual-de-operacion.md) | Copias de seguridad, restauración y recuperación del servicio. |
| [`docs/explicacion-del-codigo.md`](docs/explicacion-del-codigo.md) | Recorrido técnico del código, la base de datos y la seguridad. |
| [`docs/diagramas/`](docs/diagramas/) | Casos de uso, mockups, diagramas de clases y arquitectura (fuentes en `fuentes/`). |
| [`docs/validacion/registro-de-validaciones.md`](docs/validacion/registro-de-validaciones.md) | Reuniones y decisiones aprobadas, para firmar. |
| [`supabase/esquema/LEEME.md`](supabase/esquema/LEEME.md) | Esquema completo de la base y cómo reconstruirla. |

## Quién usa la aplicación

| Rol | Cómo entra | Qué puede hacer |
|---|---|---|
| **Estudiante** | Código institucional y la contraseña de su tarjeta | Elegir 3 Centros de Interés en orden, solo entre los autorizados para su grado y mientras la inscripción esté abierta. |
| **Docente líder** | Su correo institucional y la contraseña de su tarjeta | Ver sus centros del año y, con la asignación **aprobada**, el listado de estudiantes de cada uno, descargable en Excel. Solo lectura. |
| **Coordinación** | Su correo, contraseña y el código de 6 dígitos de una app del celular | Administrar la oferta, los estudiantes, los docentes y sus cuentas; generar, ajustar y aprobar la asignación; descargar los reportes. |

Las cuentas de estudiantes y docentes las crea coordinación desde la aplicación (pantallas Estudiantes y Docentes).
La contraseña se genera al azar, se muestra una sola vez en una tarjeta para imprimir y nunca se guarda. Si alguien la
olvida, coordinación la restablece.

## Cómo ejecutarlo en tu computador

Requisitos: [Node.js](https://nodejs.org) 22 o superior y un archivo `.env.local` con
`VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` (solo la clave **publicable**; nunca la secreta).

```bash
npm install      # instala las dependencias (solo la primera vez)
npm run dev      # abre la app en http://localhost:5173 (inicio de sesión real)
npm test         # 242 pruebas automáticas (reglas y pantallas)
npm run build    # revisa tipos y genera la versión para publicar en dist/
```

`npm run dev` usa la base de datos **real** de Supabase. Crear y restablecer cuentas solo funciona desde
`http://localhost:5173` y desde el sitio publicado: las funciones del servidor rechazan otras direcciones, como las
vistas previas de Cloudflare de otras ramas.

Para probar la importación usa `ejemplos/estudiantes_prueba.xlsx` (datos ficticios): tiene 56 filas correctas y
3 con errores a propósito. `npm run simulacion` repite la simulación de la proyección 2027 con datos ficticios
(`docs/simulacion_2027.md`).

## Organización del código

```
src/
  pages/                Pantallas (nunca hablan con Supabase directamente) y sus pruebas (*.test.tsx)
  data/                 Capa de datos: interfaces + clases que usan Supabase (enMemoria.ts: versiones para pruebas)
  lib/                  Reglas puras (algoritmo, validaciones, reportes) con sus pruebas
  pruebas/              Datos ficticios y ayudas para las pruebas de pantallas
  types.ts              Tipos de datos (reflejan las tablas de Supabase)
supabase/
  esquema/              Esquema completo de la base y datos de la oferta (para reconstruirla)
  migrations/           Cambios a la base de datos (ya aplicados; ya incluidos en esquema/)
  functions/            Edge Functions: cuentas de estudiantes y de docentes (crear, restablecer, quitar)
scripts/                Simulación 2027, copia de seguridad y pruebas contra Supabase
docs/                   Documentación, manuales, diagramas y registro de validaciones
```

Cada módulo de `src/data` define una **interfaz** (por ejemplo `RepositorioOferta`). Las pantallas la reciben en el
parámetro `fuente`: en la app, la clase que usa Supabase; en las pruebas de pantalla, una clase en memoria con las
mismas reglas (`src/data/enMemoria.ts`), que no entra en el sitio publicado.

## Reglas de privacidad

- El estudiante **no ve** al docente líder, el cupo ni su asignación.
- El estudiante solo ve centros **activos** y **autorizados para su grado**.
- Preescolar no selecciona: ve un mensaje de que su docente asigna el centro.
- El docente solo ve los estudiantes de **sus** centros y solo con la asignación aprobada: apellidos, nombres,
  grado, grupo y jornada; no ve su código ni sus preferencias. No puede leer ninguna tabla directamente.
- El inicio de sesión responde lo mismo si el código no existe o si la contraseña es incorrecta.
- Coordinación entra siempre con verificación en dos pasos.
- No hay datos reales de estudiantes en el código ni en las pruebas.

## Nota sobre dependencias

Se usa **ExcelJS** para leer y escribir Excel. `npm audit` reporta avisos moderados en librerías internas
de ExcelJS que solo se usan en servidores Node (manejo de archivos comprimidos en disco); no afectan al
navegador. La versión de SheetJS (`xlsx`) publicada en npm tiene vulnerabilidades sin corregir, por eso no se usa.
