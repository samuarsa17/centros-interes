# Documento técnico final

**Aplicación web de inscripción y asignación a Centros de Interés**
Institución Educativa San Francisco de Asís (Bucaramanga, Colombia)

| | |
|---|---|
| Autor | Samuel Arévalo Sánchez, Tecnología en Desarrollo de Software, UNAB |
| Tutora | Meredy Siza Moreno |
| Periodo de la práctica | 27 de octubre al 11 de diciembre de 2026 |
| Sitio publicado | https://centros-interes-sfa.pages.dev |
| Versión del documento | 1.0, 11 de diciembre de 2026 |

Documentos relacionados (todos en `docs/`):
- [Manual de usuario](manual-de-usuario.md).
- [Manual de operación](manual-de-operacion.md): copias de seguridad, restauración y recuperación del servicio.
- [Explicación del código](explicacion-del-codigo.md): recorrido técnico detallado, base de datos y seguridad.
- [Diagramas](diagramas/): casos de uso, mockups, clases, tipos y arquitectura. Sus fuentes editables (HTML) están en `diagramas/fuentes/`.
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

### 4.4 Base de datos

Tiene 11 tablas:
- `school_years`, `interest_centers`, `teachers`, `center_offerings` y `offering_grades`;
- `students` y `student_preferences`;
- `assignments` y `assignment_history`;
- `assignment_runs` y `assignment_run_events`.

El diagrama entidad-relación, los triggers, las funciones y las políticas están en
[explicación del código, sección 6](explicacion-del-codigo.md#6-base-de-datos). El esquema completo está en
[`supabase/esquema/`](../supabase/esquema/LEEME.md).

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
