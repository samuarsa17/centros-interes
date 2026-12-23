# Documento técnico final

**Aplicación web de inscripción y asignación a Centros de Interés**
Institución Educativa San Francisco de Asís (Bucaramanga, Colombia)

| | |
|---|---|
| Autor | Samuel Arévalo Sánchez, Tecnología en Desarrollo de Software, UNAB |
| Tutora | Meredy Siza Moreno |
| Periodo de la práctica | 27 de octubre al 11 de diciembre de 2026 |
| Sitio publicado | https://centros-interes-sfa.pages.dev |
| Versión del documento | 1.1, 23 de diciembre de 2026 (se agregó el modelo de datos completo, sección 4.4) |

Documentos relacionados (todos en `docs/`):
- [Manual de usuario](manual-de-usuario.md).
- [Manual de operación](manual-de-operacion.md): copias de seguridad, restauración y recuperación del servicio.
- [Explicación del código](explicacion-del-codigo.md): recorrido técnico detallado, base de datos y seguridad.
- [Diagramas](diagramas/): casos de uso, mockups, clases, tipos, arquitectura y modelo de datos. Sus fuentes editables (HTML y Mermaid) están en `diagramas/fuentes/`.
- [Registro de validaciones](validacion/registro-de-validaciones.md): reuniones y decisiones aprobadas.
- [Simulación 2027](simulacion_2027.md).

---

## 1. Especificación

### 1.1 Problema

Cada año, la I.E. San Francisco de Asís distribuye a sus estudiantes en **Centros de Interés**: grupos de
formación complementaria (robótica, danza, microfútbol, literatura, etc.), cada uno con un docente líder y un cupo.
Hasta 2026 la inscripción y la distribución se hacían a mano, con formularios y hojas de cálculo. Esto traía cuatro
problemas:
- era lento;
- era difícil garantizar que cada estudiante quedara en un centro autorizado para su grado;
- no era transparente cuando un centro tenía más interesados que cupos;
- no dejaba constancia de los cambios que se hacían después.

La carta del colegio del **27 de octubre de 2026** pide una aplicación web que resuelva esto para la asignación
del año 2027.

### 1.2 Alcance

**Incluye:**
- importar estudiantes desde Excel;
- administrar la oferta de centros y sus docentes líderes;
- crear las cuentas de estudiantes y docentes;
- el formulario de preferencias del estudiante;
- las fechas de inscripción;
- el algoritmo de asignación por rondas con sorteo;
- la revisión, los ajustes y la aprobación de la propuesta por parte de coordinación;
- los cuatro reportes en Excel;
- la consulta del docente;
- la copia de seguridad.

**No incluye:**
- el registro de notas o de asistencia de los centros;
- el envío de correos o mensajes (las contraseñas se entregan en tarjetas impresas);
- la integración con otros sistemas del colegio;
- el cambio de los grados autorizados de un centro ya creado desde la app (se hace con una migración).

### 1.3 Usuarios (roles)

| Rol | Cómo entra | Qué hace |
|---|---|---|
| **Estudiante** (1.° a 11.°) | Código institucional y contraseña impresa en su tarjeta | Elige 3 centros, en orden, entre los autorizados para su grado. No ve al docente, ni el cupo, ni su asignación. |
| **Docente líder** | Correo institucional y contraseña impresa | Ve sus centros y, cuando la propuesta está aprobada, la lista de sus estudiantes (con descarga en Excel). |
| **Coordinación** | Correo, contraseña y código de una app autenticadora (verificación en dos pasos obligatoria) | Administra todo: estudiantes, cuentas, oferta, docentes, fechas, asignación y reportes. |

Preescolar (prejardín, jardín y transición) **no** tiene cuenta. Sus docentes titulares deciden el centro de cada
salón y coordinación lo registra.

### 1.4 Solución

Es una aplicación web de una sola página. Coordinación la usa en el computador; estudiantes y docentes, en el
computador o en el celular. El proceso anual tiene cinco pasos:

1. Coordinación carga la oferta, los docentes y los estudiantes, y entrega las tarjetas con las contraseñas.
2. Coordinación abre la inscripción y los estudiantes eligen sus 3 centros.
3. Coordinación cierra la inscripción y genera la **propuesta**. El algoritmo asigna por rondas:
   - primero las 1.as opciones;
   - luego las 2.as;
   - por último las 3.as.

   Cuando un centro tiene más interesados que cupos, hace un sorteo con semilla y reparte los cupos en proporción
   entre los salones. Quien no alcanza cupo queda **pendiente**.
4. Coordinación revisa y ajusta a mano, con motivo y sin exceder cupos, y después **aprueba**.
5. Coordinación descarga los reportes. Los docentes consultan sus listas.

### 1.5 Arquitectura

![Arquitectura](diagramas/arquitectura.png)

| Pieza | Función |
|---|---|
| **React 19 + TypeScript** (Vite) | La interfaz. Corre en el navegador. |
| **Cloudflare Pages** | Sirve los archivos de la app. Cada cambio en la rama `main` de GitHub se publica solo. |
| **Supabase · PostgreSQL** | 11 tablas con seguridad por filas (RLS), 7 triggers de validación y funciones RPC "todo o nada". |
| **Supabase · Auth** | Contraseñas, sesiones y verificación en dos pasos (TOTP). |
| **Supabase · Edge Functions** | Tres funciones del servidor (`crear-cuentas`, `restablecer-contrasena` y `cuentas-docentes`). Son las únicas que usan la clave secreta, que nunca llega al navegador. |
| **ExcelJS** | Lee el Excel de estudiantes y genera los reportes, en el navegador. |

El frontend está ordenado en **tres capas**, y cada una solo usa la de abajo:

```
src/pages (pantallas)  →  src/data (acceso a datos)  →  src/lib (reglas puras, con pruebas)
```

Cada módulo de `src/data` define una **interfaz** (por ejemplo `RepositorioOferta`) y una clase que la implementa
con Supabase. Las pantallas reciben la interfaz como parámetro (`fuente`). En la app reciben la clase de Supabase;
en las pruebas de pantalla, una clase **en memoria** (`src/data/enMemoria.ts`) que aplica las mismas reglas.
El detalle está en el [diagrama de clases](diagramas/clases.png) y en el de [tipos](diagramas/tipos.png).

### 1.6 Reglas de negocio

Cada regla se revisa **dos veces**: en la app (`src/lib`) para avisar antes de enviar, y en la base de datos
(triggers, funciones y RLS) para que nadie pueda saltársela.

| # | Regla | Dónde la exige la base de datos |
|---|---|---|
| RN-01 | El estudiante elige exactamente 3 centros distintos (o menos, si su grado tiene menos disponibles), solo con la inscripción abierta. | `guardar_mis_preferencias`, `puedo_inscribirme` |
| RN-02 | Solo puede elegir centros **activos** y autorizados para **su grado**. | `mi_oferta`, trigger `validate_student_preference` |
| RN-03 | El estudiante nunca ve al docente líder, el cupo ni su asignación. | `mi_oferta` (solo id, línea, eje y nombre); RLS |
| RN-04 | Preescolar no elige: el centro se define por salón. | `puedo_inscribirme`; `crear-cuentas` no les crea cuenta |
| RN-05 | El cupo inicial es 35. Ninguna asignación puede superar el cupo. | `CHECK (capacity > 0)`, trigger `validate_assignment_capacity` |
| RN-06 | Asignación por rondas (1.ª, 2.ª y 3.ª opción). Con más interesados que cupos, sorteo con semilla repetible y reparto proporcional entre salones. Sin cupo → pendiente con su motivo. | La semilla y el reparto quedan guardados en `assignment_runs` |
| RN-07 | Los ajustes manuales solo se hacen en borrador, con un motivo de al menos 5 caracteres, sin exceder el cupo, y quedan en el historial con quién y cuándo. | `ajustar_asignacion`, trigger `log_assignment_change` |
| RN-08 | Hay una sola propuesta aprobada por año. Aprobarla y reabrirla (con motivo) queda registrado y no se puede borrar. | `aprobar_propuesta`, `reabrir_propuesta`, trigger `log_assignment_run_event` |
| RN-09 | No se baja el cupo por debajo de los asignados, no se desactiva un centro con asignados y un centro activo debe tener docente. | trigger `validate_offering_update` |
| RN-10 | No se desactiva a un docente que dirige un centro activo. Solo se elimina a un docente inactivo, sin centros y sin cuenta. | Clave foránea `center_offerings.teacher_id`, índice `teachers_nombre_unico` |
| RN-11 | El docente solo ve a sus estudiantes cuando la propuesta está aprobada, sin su código ni sus preferencias. | `mis_centros_docente`, `mis_estudiantes_docente` |
| RN-12 | Coordinación solo opera con la verificación en dos pasos (sesión `aal2`). | `es_coordinacion()` en todas las políticas y RPC |
| RN-13 | El inicio de sesión da el mismo mensaje para un código inexistente y para una contraseña incorrecta. | Supabase Auth (`Invalid login credentials`) |

---

## 2. Requisitos funcionales

"Origen" dice de dónde salió cada requisito:
- **Carta**: la carta del colegio del 27 de octubre de 2026.
- **Reunión (fecha)**: una decisión tomada después en una reunión. Ver el
  [registro de validaciones](validacion/registro-de-validaciones.md).

| ID | Descripción | Origen | Rol | Módulo de código |
|---|---|---|---|---|
| RF-01 | Iniciar sesión: el estudiante con su código institucional y el docente o coordinación con su correo. Se muestra la pantalla según el rol. | Carta (el estudiante entra con su código); Reunión 9 nov (alternativa A) | Todos | `src/pages/Login.tsx`, `src/data/autenticacion.ts`, `src/lib/acceso.ts` |
| RF-02 | Verificación en dos pasos (TOTP) obligatoria para coordinación: activarla en el primer ingreso y pedir el código en cada ingreso. | Reunión 9 nov | Coordinación | `src/pages/ActivarVerificacion.tsx`, `src/pages/VerificarCodigo.tsx`, `src/data/autenticacion.ts` |
| RF-03 | Importar estudiantes desde Excel (apellidos, nombres, código, grado, grupo y jornada), con revisión fila por fila antes de guardar. | Carta | Coordinación | `src/lib/excel.ts`, `src/data/estudiantes.ts`, `src/pages/AdminImportar.tsx` |
| RF-04 | Crear las cuentas de estudiantes por salón o en bloque, imprimir las tarjetas con la contraseña y restablecer contraseñas. | Reunión 9 nov | Coordinación | Edge Functions `crear-cuentas` y `restablecer-contrasena`, `src/lib/creacionCuentas.ts`, `src/pages/TarjetasCuentas.tsx` |
| RF-05 | Ver y filtrar la oferta (línea, eje, nombre, docente líder, grados y estado), y editar el cupo, el docente y si el centro está activo. | Carta | Coordinación | `src/pages/AdminOferta.tsx`, `src/data/oferta.ts`, `src/lib/oferta.ts` |
| RF-06 | Agregar un centro nuevo a la oferta: nombre, línea, eje, grados, docente y cupo. | Reunión 23 nov | Coordinación | `src/pages/AgregarCentro.tsx`, función `crear_oferta` |
| RF-07 | Administrar los docentes líderes: agregar, corregir, activar o desactivar, eliminar, buscar y filtrar. | Reunión 21 nov | Coordinación | `src/pages/AdminDocentes.tsx`, `src/data/docentes.ts`, `src/lib/docentes.ts` |
| RF-08 | Programar las fechas de inscripción, y abrirla o cerrarla en el momento. | Reunión 10 nov | Coordinación | `src/pages/SeccionInscripcion.tsx`, `src/data/inscripcion.ts`, `src/lib/inscripcion.ts` |
| RF-09 | El estudiante elige 3 centros en orden, solo entre los autorizados para su grado, y puede cambiarlos mientras la inscripción esté abierta. | Carta | Estudiante | `src/pages/SeleccionPreferencias.tsx`, `src/data/inscripcion.ts`, funciones `mi_oferta` y `guardar_mis_preferencias` |
| RF-10 | Preescolar no elige: ve un aviso, y coordinación registra el centro de cada salón según sus docentes titulares. | Carta | Estudiante, Coordinación | `src/pages/asignacion/Preescolar.tsx`, `src/lib/preescolar.ts` |
| RF-11 | Generar la propuesta: rondas, cupo inicial de 35, sorteo con semilla distribuido entre salones, y pendientes con su motivo. | Carta | Coordinación | `src/lib/asignacion.ts`, `src/pages/AdminAsignacion.tsx`, función `guardar_propuesta` |
| RF-12 | Ajustar a mano la asignación de un estudiante sin exceder cupos, con un motivo, y ver el historial de ajustes. | Carta | Coordinación | `src/lib/ajustes.ts`, `src/pages/asignacion/PanelAjuste.tsx`, `Historial.tsx`, función `ajustar_asignacion` |
| RF-13 | Aprobar la propuesta y reabrirla con motivo, con un historial que no se puede borrar. | Carta (revisa y aprueba); Reunión 20 nov (reabrir e historial) | Coordinación | `src/pages/asignacion/BarraEstado.tsx`, `HistorialPropuesta.tsx`, funciones `aprobar_propuesta` y `reabrir_propuesta` |
| RF-14 | Descargar 4 reportes en Excel: por grupo con preferencias y asignación, por centro, por centro con 2.ª y 3.ª opción, y pendientes. | Carta | Coordinación | `src/lib/reportes.ts`, `src/lib/excelReportes.ts`, `src/pages/asignacion/Reportes.tsx` |
| RF-15 | Ver por salón quién ya eligió («N de M ya eligieron»), los centros que eligió y el centro asignado. | Reunión 22 nov | Coordinación | `src/data/inscritos.ts`, `src/lib/inscritos.ts`, `src/pages/AdminImportar.tsx` |
| RF-16 | Crear, restablecer y quitar las cuentas de los docentes, con su correo institucional. | Reunión 30 nov | Coordinación | Edge Function `cuentas-docentes`, `src/data/docentes.ts`, `src/pages/AdminDocentes.tsx` |
| RF-17 | El docente ve sus centros y, con la propuesta aprobada, la lista de sus estudiantes, y puede descargarla en Excel. | Reunión 30 nov | Docente | `src/pages/MisCentros.tsx`, `src/data/misCentros.ts`, `src/lib/misCentros.ts` |
| RF-18 | Hacer copias de seguridad de la base y poder reconstruirla en un proyecto nuevo. | Carta (entrega: copia de seguridad) | Operación | `scripts/copia-de-seguridad.sh`, `supabase/esquema/`, [manual de operación](manual-de-operacion.md) |

La correspondencia línea por línea entre la carta y el código está en
[explicación del código, sección 3](explicacion-del-codigo.md#3-trazabilidad-requisito-de-la-carta--código).

---

## 3. Requisitos no funcionales

| ID | Categoría | Requisito | Cómo se cumple | Cómo se verificó |
|---|---|---|---|---|
| RNF-01 | Seguridad | Cada usuario solo puede leer y cambiar lo que le corresponde según su rol; sin sesión, nada. | RLS activo en las 11 tablas, con 17 políticas. El docente y el estudiante solo leen mediante funciones que filtran por su sesión. | Consultas por rol en la base real (10 nov): sin sesión, permiso denegado; el estudiante solo ve su fila. Se repitió en una restauración local (11 dic): anónimo denegado, sin rol 0 filas, `aal1` 0 filas, `aal2` 26 ofertas. |
| RNF-02 | Seguridad | Coordinación entra con verificación en dos pasos. | TOTP de Supabase Auth; `decidirPantalla` no muestra nada de coordinación sin `aal2`, y RLS lo exige también. | 6 pruebas manuales del inicio de sesión (18 nov); 29 pruebas automáticas de `acceso.test.ts`. |
| RNF-03 | Seguridad | La clave secreta nunca llega al navegador ni al repositorio. | El navegador solo usa la clave publicable. La secreta vive en los secretos de las Edge Functions. | Búsqueda con `git grep` de claves y contraseñas antes de cada commit; las variables de Cloudflare solo tienen la URL y la clave publicable. |
| RNF-04 | Seguridad | Las contraseñas son aleatorias, se muestran una sola vez y no se guardan. | `generarContrasena()`: 10 caracteres sin sesgo, siempre con minúscula, mayúscula y dígito. Viven solo en la memoria de la vista. | 27 pruebas de `cuentas.test.ts`; `scripts/prueba-funciones.mjs` 5/5 (401 sin credenciales, 403 sin coordinación). |
| RNF-05 | Seguridad | No revelar si un código existe. | El mismo mensaje para un código inexistente y para una contraseña incorrecta. | `acceso.test.ts`; prueba de inicio de sesión del 9 nov (5/5). |
| RNF-06 | Privacidad (Ley 1581 de 2012) | Los datos de los estudiantes (menores de edad) se muestran solo a quien los necesita, y nunca se usan datos reales en pruebas. | El estudiante no ve su asignación. El docente no ve el código ni las preferencias. Todas las pruebas usan datos ficticios (`ejemplos/`, `src/pruebas/`). La base quedó sin datos de prueba el 11 dic. | 16 casos en PGlite de las funciones del docente (30 nov); conteos después de la limpieza (11 dic): 0 estudiantes. |
| RNF-07 | Disponibilidad | El sitio debe estar disponible durante la inscripción, sin servidor propio que mantener. | Cloudflare Pages (sitio estático en red de distribución) y Supabase gestionado. Autodespliegue desde `main`. | El sitio responde desde el 18 nov; comprobado después de cada publicación (el 23 nov, con el favicon nuevo). |
| RNF-08 | Usabilidad | Interfaz en español, que se pueda usar en el celular y sea legible para todos. | Diseño adaptable (360 px o más), botones y campos de 44 px, contraste WCAG AA (4,5:1 en el texto) con la paleta del escudo, mensajes claros en cada error. | Capturas a 1100, 768 y 360 px; contraste calculado para cada color; pruebas del usuario en el sitio publicado (4 dic). |
| RNF-09 | Mantenibilidad | El código se puede entender, cambiar y probar. | Tres capas (`pages` → `data` → `lib`), interfaces en la capa de datos, TypeScript estricto, `oxlint`, nombres en español y documentación. | `npx tsc -b` y `npm run lint` sin errores; **242 pruebas automáticas** (226 de reglas y 16 de pantallas). |
| RNF-10 | Integridad | Ninguna operación deja datos a medias ni rompe una regla. | Triggers de validación y funciones RPC "todo o nada" (`guardar_propuesta`, `guardar_mis_preferencias`, `crear_oferta`). | Pruebas en la base real con el cupo lleno, una oferta inactiva y la inscripción cerrada (20 y 23 nov; `crear_oferta` 13/13). |
| RNF-11 | Rendimiento | La app responde rápido con todo el colegio (unos 930 estudiantes en 2027). | Lecturas por páginas de 1000 filas, cuentas en lotes de 200, ExcelJS cargado solo cuando se usa, y el algoritmo en el navegador. | Simulación 2027 con 928 estudiantes ficticios: cada generación tarda unos **3 ms** (con 3000 estudiantes, unos 5 ms). |
| RNF-12 | Copias de seguridad | Poder recuperar la base si se pierde o se daña. | `scripts/copia-de-seguridad.sh` (`pg_dump` de la estructura, los datos y las cuentas), el esquema completo en `supabase/esquema/` y el procedimiento en el manual de operación. | Restauración completa en un PostgreSQL vacío (11 dic): 11 tablas, 23 funciones, 7 triggers, 17 políticas, la oferta completa y RLS funcionando igual. |
| RNF-13 | Auditoría | Saber quién cambió qué, cuándo y por qué. | `assignment_history` (ajustes) y `assignment_run_events` (generada, aprobada, reabierta). Solo los escriben triggers y nadie puede borrarlos. | Pruebas en la base real (20 y 22 nov): cada ajuste, aprobación y reapertura quedó con su autor y su motivo. |

---

## 4. Diseño

### 4.1 Casos de uso

Un diagrama por rol:

| Estudiante | Docente | Coordinación |
|---|---|---|
| ![Casos de uso del estudiante](diagramas/casos-de-uso-estudiante.png) | ![Casos de uso del docente](diagramas/casos-de-uso-docente.png) | ![Casos de uso de coordinación](diagramas/casos-de-uso-coordinacion.png) |

### 4.2 Mockups

Son bocetos de baja fidelidad de las seis pantallas principales. Las capturas de las pantallas terminadas están en el
[manual de usuario](manual-de-usuario.md).

| | |
|---|---|
| ![Inicio de sesión](diagramas/mockups/01-inicio-sesion.png) | ![Selección de preferencias](diagramas/mockups/02-seleccion-preferencias.png) |
| ![Mis Centros](diagramas/mockups/03-mis-centros.png) | ![Asignación](diagramas/mockups/04-asignacion.png) |
| ![Reportes](diagramas/mockups/05-reportes.png) | ![Oferta](diagramas/mockups/06-oferta.png) |

### 4.3 Diagrama de clases

Son dos diagramas: la capa de datos con las pantallas que la usan, y los tipos de datos principales.

![Diagrama de clases de la capa de datos](diagramas/clases.png)

![Diagrama de clases de los tipos principales](diagramas/tipos.png)

Cómo leerlo:
- **Interfaces** de la capa de datos: `RepositorioOferta`, `RepositorioDocentes`, `RepositorioEstudiantes`,
  `RepositorioAsignacion`, `InscripcionEstudiante`, `FechasCoordinacion` y `LecturaInscritos`.
- Cada una tiene **dos implementaciones**:
  - la clase de Supabase (`OfertaSupabase`, etc.), que usa la app publicada;
  - la clase en memoria (`OfertaEnMemoria`, etc.), que usan las pruebas de pantalla.
- Las **pantallas** dependen solo de la interfaz (inyección de dependencias por el parámetro `fuente`).
- Los **tipos principales** de `src/types.ts` son:
  - `Estudiante` y su extensión `EstudianteRegistrado`;
  - `Oferta` y `OfertaPublica`;
  - `Propuesta` y `AsignacionPropuesta`;
  - `DatosAsignacion`, `Salon`, `CambioHistorial` y `EventoPropuesta`.

### 4.4 Modelo de datos

La base de datos es **PostgreSQL 17**, alojada en Supabase. Es un modelo **relacional** con 11 tablas propias, más la
tabla de cuentas que administra Supabase (`auth.users`). Los nombres de tablas y columnas están en inglés; la
aplicación los muestra en español.

El modelo responde a cuatro preguntas del colegio:
1. **¿Qué se ofrece?** Años escolares, centros, docentes, ofertas y los grados que puede atender cada oferta.
2. **¿Quién participa?** Los estudiantes de cada año.
3. **¿Qué eligió cada estudiante?** Sus preferencias, en orden.
4. **¿Qué se decidió y quién lo decidió?** Las propuestas de asignación, las asignaciones y sus dos historiales.

#### 4.4.1 Diagrama entidad-relación

![Diagrama entidad-relación de la base de datos](diagramas/modelo-datos.png)

Cómo leerlo:
- Cada caja es una tabla, con el **tipo**, el **nombre** y el **papel** de cada columna.
- **PK** es la llave primaria, **FK** una llave foránea y **UK** un valor que no se puede repetir. Una columna marcada
  «FK,UK» es foránea y además forma parte de una combinación única.
- Las líneas unen las tablas relacionadas. Los extremos indican cuántos registros participan:
  - `||` significa exactamente uno;
  - `|o` significa cero o uno;
  - `o{` significa cero o muchos.
- La fuente editable es [`diagramas/fuentes/modelo-datos.mmd`](diagramas/fuentes/modelo-datos.mmd), en formato Mermaid.

#### 4.4.2 Relaciones

| Tabla principal | Tabla relacionada | Llave foránea | Cardinalidad | Si se borra la principal |
|---|---|---|---|---|
| `school_years` | `students` | `students.school_year_id` | 1 a muchos | No se permite |
| `school_years` | `center_offerings` | `center_offerings.school_year_id` | 1 a muchos | No se permite |
| `school_years` | `assignment_runs` | `assignment_runs.school_year_id` | 1 a muchos | No se permite |
| `school_years` | `assignment_run_events` | `assignment_run_events.school_year_id` | 1 a muchos | No se permite |
| `interest_centers` | `center_offerings` | `center_offerings.center_id` | 1 a muchos | No se permite |
| `teachers` | `center_offerings` | `center_offerings.teacher_id` (vacía = «Por definir») | 0..1 a muchos | No se permite |
| `center_offerings` | `offering_grades` | `offering_grades.offering_id` | 1 a muchos | Se borran sus grados |
| `students` | `student_preferences` | `student_preferences.student_id` | 1 a 0..3 | Se borran sus preferencias |
| `center_offerings` | `student_preferences` | `student_preferences.offering_id` | 1 a muchos | No se permite |
| `students` | `assignments` | `assignments.student_id` (única) | 1 a 0..1 | Se borra su asignación |
| `center_offerings` | `assignments` | `assignments.offering_id` (vacía = pendiente) | 0..1 a muchos | No se permite |
| `assignment_runs` | `assignments` | `assignments.run_id` | 0..1 a muchos | No se permite |
| `assignments` | `assignment_history` | `assignment_history.assignment_id` | 0..1 a muchos | El historial se conserva y la llave queda vacía |
| `assignment_runs` | `assignment_run_events` | `assignment_run_events.run_id` | 0..1 a muchos | El acta se conserva y la llave queda vacía |
| `auth.users` | `students` y `teachers` | `auth_user_id` (única) | 0..1 a 0..1 | Se desvincula: la llave queda vacía |

`center_offerings` es la tabla central. Resuelve la relación de muchos a muchos entre centros, docentes y años: el
mismo centro puede ofrecerse varios años, y en un mismo año con varios docentes. Lo mismo hacen `offering_grades`
(ofertas ↔ grados) y `student_preferences` (estudiantes ↔ ofertas).

#### 4.4.3 Normalización

El modelo está en **tercera forma normal (3FN)**:
- **1FN:** cada columna guarda un solo valor. Por ejemplo, los grados de una oferta no se guardan como una lista en una
  columna, sino como filas de `offering_grades`; y las 3 preferencias son 3 filas de `student_preferences`, no 3 columnas.
- **2FN:** cada tabla tiene una llave primaria simple (`id`), así que ninguna columna depende de solo una parte de la llave.
- **3FN:** ninguna columna depende de otra que no sea la llave. El nombre, la línea y el eje del centro viven solo en
  `interest_centers`, y el nombre del docente solo en `teachers`; la oferta guarda únicamente sus llaves foráneas.

Hay dos repeticiones a propósito, para no perder la auditoría:
- `assignment_history.student_id`: el historial guarda el estudiante, porque al generar una propuesta nueva se borran
  las asignaciones anteriores y `assignment_id` queda vacío.
- `assignment_run_events.school_year_id`: el acta guarda el año, porque si se borra una propuesta `run_id` queda vacío
  y el acta debe seguir apareciendo en el año correcto.

Los **grados** no tienen tabla propia: son un catálogo cerrado de 14 valores (`PREJARDIN`, `JARDIN`, `TRANSICION`,
`1` a `11`) y una restricción CHECK rechaza cualquier otro valor en `students` y en `offering_grades`.

#### 4.4.4 Diccionario de datos

En todas las tablas, `id` es la llave primaria, un número entero (`bigint`) que la base asigna sola. «Obligatoria: Sí»
significa que la columna no puede quedar vacía. Las fechas (`timestamptz`) se guardan con zona horaria y la aplicación
las muestra en hora de Colombia.

**`school_years`**: años escolares. Exactamente uno está activo.

| Columna | Tipo | Obligatoria | Llave | Descripción y reglas |
|---|---|---|---|---|
| `id` | bigint | Sí | PK | Identificador. |
| `year` | integer | Sí | UK | Año escolar, por ejemplo 2027. No se repite. |
| `is_active` | boolean | Sí | | Año en curso. Por defecto, falso. |
| `enrollment_opens_at` | timestamptz | No | | Apertura de la inscripción. Vacía = inscripción cerrada. |
| `enrollment_closes_at` | timestamptz | No | | Cierre de la inscripción. Debe ser posterior a la apertura (CHECK). |

**`interest_centers`**: catálogo de Centros de Interés, sin importar el año.

| Columna | Tipo | Obligatoria | Llave | Descripción y reglas |
|---|---|---|---|---|
| `id` | bigint | Sí | PK | Identificador. |
| `name` | text | Sí | UK | Nombre del centro. No se repite. |
| `training_line` | text | No | | Línea de formación, por ejemplo «Expresión Franciscana». |
| `interest_axis` | text | No | | Eje, por ejemplo «Expresión Corporal». |
| `description` | text | No | | Descripción libre (hoy no se usa). |
| `is_active` | boolean | Sí | | Centro vigente en el catálogo. Por defecto, verdadero. |

**`teachers`**: docentes líderes.

| Columna | Tipo | Obligatoria | Llave | Descripción y reglas |
|---|---|---|---|---|
| `id` | bigint | Sí | PK | Identificador. |
| `full_name` | text | Sí | UK | Nombre completo. Único sin importar mayúsculas ni espacios repetidos (índice `teachers_nombre_unico`). |
| `email` | text | No | UK | Correo institucional, solo para la cuenta del docente. Formato válido y hasta 254 caracteres (CHECK); único sin importar mayúsculas. |
| `is_active` | boolean | Sí | | Docente vigente. La aplicación no deja desactivar a quien dirige un centro activo. |
| `auth_user_id` | uuid | No | FK, UK | Cuenta del docente en `auth.users`. Vacía = sin cuenta. |

**`center_offerings`**: la oferta de un año, es decir, un centro con su docente y su cupo.

| Columna | Tipo | Obligatoria | Llave | Descripción y reglas |
|---|---|---|---|---|
| `id` | bigint | Sí | PK | Identificador. |
| `school_year_id` | bigint | Sí | FK, UK | Año de la oferta. |
| `center_id` | bigint | Sí | FK, UK | Centro que se ofrece. |
| `teacher_id` | bigint | No | FK, UK | Docente líder. Vacío = «Por definir». La combinación año + centro + docente no se repite. |
| `capacity` | integer | Sí | | Cupo. Por defecto 35 y siempre mayor que 0 (CHECK); no puede bajar de los ya asignados (trigger). |
| `is_active` | boolean | Sí | | Si los estudiantes la pueden elegir. Activa exige docente; no se desactiva con estudiantes asignados (trigger). |

**`offering_grades`**: grados que puede atender cada oferta.

| Columna | Tipo | Obligatoria | Llave | Descripción y reglas |
|---|---|---|---|---|
| `id` | bigint | Sí | PK | Identificador. |
| `offering_id` | bigint | Sí | FK, UK | Oferta. Si se borra la oferta, se borran sus grados. |
| `grade` | text | Sí | UK | Grado del catálogo cerrado (CHECK). Una oferta no repite grado. |

**`students`**: estudiantes de un año escolar, importados desde Excel.

| Columna | Tipo | Obligatoria | Llave | Descripción y reglas |
|---|---|---|---|---|
| `id` | bigint | Sí | PK | Identificador. |
| `school_year_id` | bigint | Sí | FK, UK | Año escolar. |
| `institutional_code` | text | Sí | UK | Código institucional. No se repite dentro del mismo año. Con él entra el estudiante. |
| `last_names` | text | Sí | | Apellidos. |
| `first_names` | text | Sí | | Nombres. |
| `grade` | text | Sí | | Grado del catálogo cerrado (CHECK). |
| `school_group` | text | No | | Grupo, por ejemplo «A». |
| `school_shift` | text | No | | Jornada: `MAÑANA`, `TARDE` o `ÚNICA`. |
| `is_active` | boolean | Sí | | Estudiante vigente. Solo los activos entran en la asignación. |
| `auth_user_id` | uuid | No | FK, UK | Cuenta del estudiante en `auth.users`. Vacía = sin cuenta (preescolar no tiene). |

**`student_preferences`**: las opciones de cada estudiante, en orden.

| Columna | Tipo | Obligatoria | Llave | Descripción y reglas |
|---|---|---|---|---|
| `id` | bigint | Sí | PK | Identificador. |
| `student_id` | bigint | Sí | FK, UK | Estudiante. Si se borra el estudiante, se borran sus preferencias. |
| `offering_id` | bigint | Sí | FK, UK | Oferta elegida. El estudiante no repite oferta. Debe estar activa, ser del mismo año y estar autorizada para su grado (trigger). |
| `preference_rank` | smallint | Sí | UK | Orden: 1, 2 o 3 (CHECK). El estudiante no repite posición. |

**`assignment_runs`**: cada propuesta de asignación generada.

| Columna | Tipo | Obligatoria | Llave | Descripción y reglas |
|---|---|---|---|---|
| `id` | bigint | Sí | PK | Identificador. |
| `school_year_id` | bigint | Sí | FK | Año de la propuesta. Solo puede haber una aprobada por año (índice único parcial). |
| `seed` | bigint | Sí | | Semilla del sorteo: con la misma semilla y los mismos datos, el resultado se repite. |
| `proportional_by_group` | boolean | Sí | | Si los cupos se repartieron en proporción entre los salones. |
| `status` | text | Sí | | `draft` (borrador) o `approved` (aprobada) (CHECK). Aprobada exige fecha de aprobación. |
| `created_by` | uuid | No | FK | Cuenta de coordinación que la generó. |
| `created_at` | timestamptz | Sí | | Fecha de creación. |
| `approved_by` | uuid | No | FK | Cuenta que la aprobó. |
| `approved_at` | timestamptz | No | | Fecha de aprobación. |
| `reopened_by` | uuid | No | FK | Cuenta que la reabrió por última vez. |
| `reopened_at` | timestamptz | No | | Fecha de la última reapertura. |
| `reopen_reason` | text | No | | Motivo de la última reapertura. |

**`assignments`**: el centro asignado a cada estudiante en la propuesta vigente.

| Columna | Tipo | Obligatoria | Llave | Descripción y reglas |
|---|---|---|---|---|
| `id` | bigint | Sí | PK | Identificador. |
| `student_id` | bigint | Sí | FK, UK | Estudiante. Tiene una sola asignación. |
| `offering_id` | bigint | No | FK | Oferta asignada. Vacía si está pendiente. Debe estar activa, autorizada para su grado y con cupo (triggers). |
| `run_id` | bigint | No | FK | Propuesta a la que pertenece. |
| `preference_rank` | smallint | No | | Opción con la que quedó: 1, 2 o 3 (CHECK). En un ajuste manual, la posición del centro entre sus opciones. Vacía si no fue una de sus opciones, en preescolar y en pendientes. |
| `status` | text | Sí | | `assigned` (con centro) o `pending` (sin centro) (CHECK). |
| `origin` | text | No | | Cómo se asignó: `algorithm`, `preschool` o `manual` (CHECK). |
| `notes` | text | No | | Motivo del pendiente: `sin_cupo`, `sin_preferencias`, `sin_opciones_validas` o `preescolar_sin_asignar`. |
| `assigned_at` | timestamptz | No | | Fecha de la asignación. |

**`assignment_history`**: historial de ajustes. Lo escribe solo un trigger.

| Columna | Tipo | Obligatoria | Llave | Descripción y reglas |
|---|---|---|---|---|
| `id` | bigint | Sí | PK | Identificador. |
| `assignment_id` | bigint | No | FK | Asignación que cambió. Queda vacía si la asignación se borra. |
| `student_id` | bigint | No | FK | Estudiante afectado. |
| `previous_offering_id` | bigint | No | FK | Oferta anterior. Vacía si estaba pendiente. |
| `new_offering_id` | bigint | No | FK | Oferta nueva. Vacía si quedó pendiente. |
| `change_reason` | text | No | | Motivo que escribió coordinación (al menos 5 caracteres). |
| `changed_by` | uuid | No | FK | Cuenta que hizo el cambio. |
| `changed_at` | timestamptz | Sí | | Fecha del cambio. |

**`assignment_run_events`**: «libro de actas» de las propuestas. Lo escribe solo un trigger y nadie lo puede modificar ni borrar.

| Columna | Tipo | Obligatoria | Llave | Descripción y reglas |
|---|---|---|---|---|
| `id` | bigint | Sí | PK | Identificador. |
| `run_id` | bigint | No | FK | Propuesta. Queda vacía si la propuesta se borra. |
| `school_year_id` | bigint | Sí | FK | Año escolar. |
| `event` | text | Sí | | `generada`, `aprobada` o `reabierta` (CHECK). |
| `reason` | text | No | | Motivo de la reapertura. |
| `created_by` | uuid | No | | Cuenta que hizo el cambio. |
| `created_at` | timestamptz | Sí | | Fecha del evento. |

**`auth.users`** (de Supabase): cuentas de acceso. La aplicación solo usa el `id`, el correo y `app_metadata.rol`
(`estudiante`, `docente` o `coordinacion`). Las contraseñas las guarda Supabase cifradas; la aplicación nunca las
almacena.

#### 4.4.5 Reglas de integridad y seguridad en la base

Además de las llaves y las restricciones CHECK, la base hace cumplir las reglas del colegio con **7 triggers**:

| Trigger | Tabla | Qué impide o registra |
|---|---|---|
| `check_assignment_grade` | `assignments` | Asignar un centro no autorizado para el grado del estudiante. |
| `check_assignment_capacity` | `assignments` | Pasar del cupo de la oferta. |
| `check_assignment_active_offering` | `assignments` | Asignar a una oferta inactiva. |
| `check_student_preference` | `student_preferences` | Que un estudiante inactivo elija, o que se elija una oferta inactiva, de otro año o no autorizada para su grado. |
| `check_offering_update` | `center_offerings` | Bajar el cupo por debajo de los asignados, desactivar con asignados o activar sin docente. |
| `log_assignment_change` | `assignments` | Registra en `assignment_history` cada cambio de centro o de estado de una asignación (los ajustes), con quién y por qué. |
| `log_assignment_run_event` | `assignment_runs` | Registra en `assignment_run_events` cada propuesta generada, aprobada o reabierta. |

Las 11 tablas tienen **seguridad por filas (RLS)** con 17 políticas: sin sesión no se ve nada, el estudiante solo ve lo
suyo y coordinación lo ve todo, pero solo con verificación en dos pasos. El docente no lee ninguna tabla
directamente: usa funciones que filtran por su cuenta (ver RNF-01).

El esquema completo, que crea todo lo anterior, está en [`supabase/esquema/`](../supabase/esquema/LEEME.md). Las
funciones y las políticas se explican en detalle en la
[explicación del código, sección 6](explicacion-del-codigo.md#6-base-de-datos).

---

## 5. Metodología

Se trabajó con un **proceso iterativo e incremental**, en cuatro entregas semanales que fijó la carta, más una fase
de cierre. Cada semana tuvo el mismo ciclo:

1. **Acordar** con la tutora y la coordinación del colegio lo que se iba a construir. Las decisiones quedaron
   anotadas con su fecha en el [registro de validaciones](validacion/registro-de-validaciones.md).
2. **Diseñar** primero lo más delicado: el esquema de seguridad (roles, RLS, verificación en dos pasos) se diseñó y
   aprobó **antes** de conectar la app a datos reales.
3. **Construir** en la rama `Develop`, con reglas puras y pruebas automáticas, y la base de datos con migraciones
   revisadas una por una antes de aplicarlas.
4. **Probar**:
   - pruebas automáticas;
   - pruebas manuales contra la base real con cuentas y datos ficticios;
   - revisión del usuario en el navegador.
5. **Publicar**: unir `Develop` a `main`, que se publica solo en Cloudflare Pages.

| Semana | Fecha | Resultado |
|---|---|---|
| 1 | 3 nov | Base de datos, interfaz, oferta 2027, importación desde Excel y formulario de preferencias (prototipo). |
| 2 | 9 nov | Algoritmo de asignación, cupos, ajustes, aprobación y los 4 reportes; simulación 2027. |
| 3 | 17 nov | Seguridad: políticas RLS, cuentas, inicio de sesión real con verificación en dos pasos; publicación (18 nov). Todas las pantallas conectadas a Supabase (20 nov). |
| 4 | 23 nov | Docentes, Agregar centro, estilo con la paleta del escudo, historial de la propuesta. |
| Cierre | 24 nov a 11 dic | Cuentas de docentes y pantalla «Mis Centros», eliminación del modo demostración, limpieza de datos de prueba, manuales, esquema y copias de seguridad, este documento. |

**Herramientas:**
- Visual Studio Code;
- Git y GitHub (repositorio privado);
- Node.js, Vite y Vitest;
- el panel y la CLI de Supabase;
- Cloudflare Pages;
- Claude Code, como asistente de programación (ver la [sección 8](#8-uso-de-inteligencia-artificial)).

---

## 6. Resultados

- **La aplicación está publicada y funcionando** en https://centros-interes-sfa.pages.dev, con los tres roles.
- **Los 18 requisitos funcionales están implementados**: los 13 de la carta más 5 pedidos en las reuniones.
- **Base de datos:** 11 tablas con RLS, 17 políticas, 7 triggers, 23 funciones y 15 migraciones versionadas. La base
  está limpia y lista para 2027:
  - la oferta del colegio: 26 ofertas, 23 centros y 20 docentes;
  - ningún estudiante ni dato de prueba.
- **Calidad del código:**

  | Medida | Valor |
  |---|---|
  | Líneas de TypeScript en `src/` | ≈ 8700 |
  | Pruebas automáticas | 242, todas pasan |
  | Pruebas de reglas | 226 |
  | Pruebas de pantallas | 16 |
  | Errores de tipos | 0 |
  | Errores de lint | 0 |

- **Simulación 2027**, con 928 estudiantes ficticios y la oferta actual:
  - el 51 % obtiene su 1.ª opción;
  - quedan **328 pendientes (35 %)**, casi todos de 6.° a 11.°, donde faltan **308 cupos**;
  - aunque se activen los 6 centros «por definir», en 6.° a 11.° siguen faltando 98 cupos.

  Este hallazgo se informó al colegio: la herramienta funciona, pero **la oferta de bachillerato no alcanza** y
  conviene abrir más centros antes de la inscripción.
- **Entregables:**
  - código fuente;
  - manual de usuario con capturas;
  - manual de operación;
  - copia de seguridad y esquema completo;
  - diagramas;
  - registro de validaciones;
  - este documento.

---

## 7. Conclusiones

1. La aplicación cumple lo que pide la carta del colegio y lo que se acordó después. El proceso pasa de semanas de
   trabajo manual a minutos, y cada decisión queda registrada.
2. Poner las reglas **en la base de datos** (RLS, triggers y funciones "todo o nada"), y no solo en la pantalla, fue
   la decisión más importante de seguridad. Aunque alguien se saltara la app, no podría ver datos ajenos ni romper
   un cupo.
3. Diseñar la seguridad **antes** de conectar datos reales evitó tener que rehacer pantallas. Era especialmente
   importante con datos de menores de edad (Ley 1581 de 2012).
4. Separar las reglas puras (`src/lib`) del acceso a datos (`src/data`) permitió probar el algoritmo y los reportes
   sin internet. Las interfaces permitieron probar también las pantallas sin tocar la base real.
5. La simulación mostró un problema que no era de software: faltan cupos en bachillerato. Una herramienta de
   asignación también sirve para planear la oferta.
6. **Trabajo futuro:**
   - cambiar desde la app los grados autorizados de un centro;
   - activar la verificación en dos pasos en la cuenta institucional del panel de Supabase;
   - decidir quién mantendrá el repositorio, que hoy está en la cuenta personal del autor.

---

## 8. Uso de inteligencia artificial

> **Nota para el autor:** esta sección debe revisarla y, si hace falta, reescribirla Samuel con sus propias
> palabras, porque describe su forma de trabajo.

**Herramienta.** Se usó **Claude Code** (Anthropic), un asistente de programación que trabaja en el editor y la
terminal. No se usó ninguna otra herramienta de IA para el código.

**Para qué se usó:**
- proponer y escribir código (componentes React, reglas en TypeScript, migraciones SQL y Edge Functions) a partir
  de los requisitos que el autor le daba;
- escribir pruebas automáticas y revisar errores de tipos y de lint;
- explicar conceptos nuevos para el autor: RLS, verificación en dos pasos, triggers, CORS y sesiones;
- redactar borradores de la documentación (README, explicación del código, manuales, este documento y los
  diagramas) y los mockups, al final del proyecto.

**Reglas que se le pusieron.** Estaban escritas en el archivo de contexto del proyecto (`CLAUDE.md`):
- explicar todo en español;
- avanzar paso a paso;
- **antes de cambiar la base de datos, mostrar el SQL, explicar sus consecuencias y esperar la aprobación**;
- no usar nunca datos reales de estudiantes;
- no poner claves secretas en el código;
- no hacer commits sin aprobación.

**Cómo se validó lo que produjo:**
1. **Decisiones humanas.** Todas las decisiones de diseño las tomó el autor con la tutora y la coordinación del
   colegio: los roles, qué ve cada uno, la alternativa de inicio de sesión, los colores y las reglas de los docentes.
   La IA presentaba alternativas con su comparación y el autor elegía.
2. **Aprobación de cada cambio en la base.** Cada migración se leyó y aprobó antes de aplicarse, y después se
   comprobó que lo aplicado era idéntico al archivo (comparación con md5).
3. **Pruebas automáticas.** 242 pruebas, `tsc` y `oxlint` se ejecutan antes de cada commit.
4. **Pruebas manuales** del autor en el navegador y en el sitio publicado, con cuentas de prueba de cada rol.
5. **Pruebas contra la base real** de cada política y función, simulando cada rol (anónimo, estudiante, docente y
   coordinación con y sin el segundo paso).
6. **Revisión en las reuniones** con la tutora y la coordinación, donde se mostraron las pantallas funcionando.
7. **Revisión de seguridad** antes de publicar: búsqueda de claves y contraseñas en el repositorio y revisión de los
   avisos del asesor de seguridad de Supabase.

**Responsabilidad.** El autor responde por todo el código entregado. Lo que la IA propuso se aceptó solo después
de entenderlo y probarlo. Lo que no se entendía se pedía explicar antes de seguir.
