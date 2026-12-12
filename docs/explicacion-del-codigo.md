# Explicación del código — Centros de Interés

Aplicación web para inscribir y asignar a los estudiantes de la I.E. San Francisco de Asís (Bucaramanga) en los
Centros de Interés. Los estudiantes eligen, en orden, tres centros autorizados para su grado. Coordinación administra
la oferta, genera una propuesta de asignación con un sorteo justo y auditable, la ajusta, la aprueba y descarga los
reportes en Excel. Cada docente líder consulta sus centros y, con la asignación aprobada, la lista de sus estudiantes.

## Cómo leer este documento

- Está pensado para alguien que sabe lo básico de programación. Las palabras técnicas están en el
  [glosario](#10-glosario).
- Los enlaces llevan al archivo y a la **línea exacta**, por ejemplo
  [`asignar`](../src/lib/asignacion.ts#L226). Funcionan en GitHub y en VS Code.
- Los números de línea se verificaron el **2 de diciembre de 2026** en la rama `Develop`, con las cuentas de docentes. Si el
  código cambia después, algunos números pueden moverse unas líneas: el nombre de la función sigue siendo la referencia.
- Todos los ejemplos usan datos **ficticios**. El documento no contiene claves, contraseñas ni datos de estudiantes.

---

## 1. Arquitectura

### 1.1 Las piezas

| Pieza | Qué es | Qué hace en este proyecto |
|---|---|---|
| **React + TypeScript** (con Vite) | Librería para construir pantallas + JavaScript con tipos | Toda la interfaz: inicio de sesión, formulario del estudiante y pantallas de coordinación. Corre en el navegador. |
| **Cloudflare Pages** | Alojamiento de sitios estáticos | Sirve los archivos de la app en `https://centros-interes-sfa.pages.dev`. No guarda datos. |
| **Supabase** | Plataforma sobre PostgreSQL | Todo lo que vive en el servidor: |
| · PostgreSQL | Base de datos | Estudiantes, oferta, preferencias, propuestas e historial. |
| · Auth | Inicio de sesión | Contraseñas, sesiones y verificación en dos pasos (TOTP). |
| · RLS | Seguridad por filas | Decide, fila por fila, qué puede leer o cambiar cada usuario. |
| · Triggers y funciones RPC | Código dentro de la base | Validan reglas (cupos, grados, fechas) y hacen operaciones "todo o nada". |
| · Edge Functions | Pequeños programas en el servidor | Crear cuentas de estudiantes y de docentes, restablecer contraseñas y quitar cuentas de docentes (necesitan una clave secreta que nunca llega al navegador). |
| **GitHub** | Repositorio de código | Guarda el código y su historia. Cada cambio en la rama `main` se publica solo en Cloudflare. |

### 1.2 Cómo se comunican

```mermaid
flowchart LR
  U["Navegador<br/>(estudiante, docente o coordinación)"]
  GH["GitHub<br/>rama main"]
  CF["Cloudflare Pages<br/>archivos de la app"]
  subgraph SB["Supabase"]
    AUTH["Auth<br/>contraseña + TOTP"]
    API["API REST<br/>tablas y funciones RPC"]
    DB[("PostgreSQL<br/>RLS + triggers")]
    EF["Edge Functions<br/>crear-cuentas<br/>restablecer-contrasena<br/>cuentas-docentes"]
  end
  GH -- "push → build automático" --> CF
  CF -- "HTML, JS, CSS" --> U
  U -- "iniciar sesión" --> AUTH
  U -- "leer / guardar con su sesión" --> API
  API --> DB
  U -- "crear cuentas (solo coordinación)" --> EF
  EF -- "clave secreta" --> DB
  EF -- "crear usuario" --> AUTH
```

Puntos clave:

1. El navegador descarga la app desde Cloudflare y después habla **directamente** con Supabase.
2. El navegador solo tiene la **clave publicable**. Por sí sola no da acceso a nada: las políticas RLS deciden qué
   ve cada persona según su sesión.
3. Las únicas operaciones que necesitan la **clave secreta** (crear usuarios en Auth) están en las Edge Functions, que
   corren en el servidor de Supabase.

### 1.3 Las tres capas del frontend

El código del navegador está ordenado en tres capas, y cada una solo llama a la de abajo:

```
src/pages  (pantallas)  →  src/data  (conexión con Supabase)  →  src/lib  (reglas puras)
```

- **`src/pages`**: lo que se ve. No consultan la base directamente.
- **`src/data`**: el único lugar que habla con Supabase. El cliente se crea en un solo sitio,
  [`obtenerSupabase`](../src/lib/supabase.ts#L13).
- **`src/lib`**: reglas puras (sin internet ni pantalla): el algoritmo, las validaciones, los reportes. Por eso se
  pueden probar con pruebas automáticas.

Muchas reglas existen **dos veces a propósito**: en `src/lib` (para avisar al usuario antes de enviar) y en la base de
datos (para que nadie pueda saltárselas). La base de datos siempre tiene la última palabra.

### 1.4 Una sola versión: la real

La app publicada usa siempre Supabase; no tiene datos simulados. Para practicar sin datos reales se importa el Excel
ficticio `ejemplos/estudiantes_prueba.xlsx`.

Las clases en memoria de [`src/data/enMemoria.ts`](../src/data/enMemoria.ts) existen **solo para las pruebas de
pantalla** (sección 8). No las importa ninguna pantalla, así que no entran en el sitio publicado.

---

## 2. Mapa de carpetas

### 2.1 `src/pages`: las pantallas

| Archivo | Qué es |
|---|---|
| [`App.tsx`](../src/App.tsx#L31) | Punto de entrada: decide qué pantalla mostrar según la sesión (no hay enrutador). |
| [`Login.tsx`](../src/pages/Login.tsx#L11) | Inicio de sesión (estudiantes con código; docentes y coordinación con correo). |
| [`VerificarCodigo.tsx`](../src/pages/VerificarCodigo.tsx#L13) | Coordinación escribe el código de 6 dígitos de su app autenticadora. |
| [`ActivarVerificacion.tsx`](../src/pages/ActivarVerificacion.tsx#L14) | Coordinación activa la verificación en dos pasos (código QR). |
| [`SeleccionPreferencias.tsx`](../src/pages/SeleccionPreferencias.tsx#L23) | El estudiante elige sus 3 centros en orden. |
| [`AdminOferta.tsx`](../src/pages/AdminOferta.tsx#L17) | Coordinación: ver, filtrar y editar la oferta. |
| [`AgregarCentro.tsx`](../src/pages/AgregarCentro.tsx#L35) | Ventana para agregar un centro al año activo. |
| [`AdminImportar.tsx`](../src/pages/AdminImportar.tsx#L42) | Coordinación: estudiantes (importar Excel, salones, cuentas, inscripción). |
| [`SeccionInscripcion.tsx`](../src/pages/SeccionInscripcion.tsx#L15) | Fechas de apertura y cierre de la inscripción. |
| [`TarjetasCuentas.tsx`](../src/pages/TarjetasCuentas.tsx#L23) | Tarjetas imprimibles con la contraseña (código del estudiante o correo del docente). |
| [`AdminDocentes.tsx`](../src/pages/AdminDocentes.tsx#L42) | Coordinación: docentes líderes, su correo y su cuenta (crear, restablecer contraseña, quitar). |
| [`MisCentros.tsx`](../src/pages/MisCentros.tsx#L19) | El docente ve sus centros y, con la asignación aprobada, sus estudiantes (con descarga en Excel). |
| [`AdminAsignacion.tsx`](../src/pages/AdminAsignacion.tsx#L20) | Coordinación: generar, ajustar, aprobar y reportar la asignación. |
| [`Iconos.tsx`](../src/pages/Iconos.tsx#L6), [`Logo.tsx`](../src/pages/Logo.tsx#L8), [`Paginacion.tsx`](../src/pages/Paginacion.tsx#L6) | Piezas visuales reutilizables (iconos, escudo, paginación). |

**`src/pages/asignacion`** (partes de la pantalla Asignación):

| Archivo | Qué es |
|---|---|
| [`comun.ts`](../src/pages/asignacion/comun.ts#L16) | Convierte los datos de la pantalla en la entrada del algoritmo (`prepararEntrada`). |
| [`Preescolar.tsx`](../src/pages/asignacion/Preescolar.tsx#L7) | Elegir el centro de cada salón de preescolar. |
| [`BarraEstado.tsx`](../src/pages/asignacion/BarraEstado.tsx#L9) | Borrador / Aprobada, con Aprobar y Reabrir. |
| [`ResumenPropuesta.tsx`](../src/pages/asignacion/ResumenPropuesta.tsx#L7) | Cuántos obtuvieron 1.ª, 2.ª, 3.ª opción, pendientes y ocupación. |
| [`Buscador.tsx`](../src/pages/asignacion/Buscador.tsx#L10) | Buscar un estudiante y ver su asignación y preferencias. |
| [`Pendientes.tsx`](../src/pages/asignacion/Pendientes.tsx#L9) | Lista de estudiantes sin centro. |
| [`PanelAjuste.tsx`](../src/pages/asignacion/PanelAjuste.tsx#L8) | Cambiar o asignar el centro de un estudiante, con motivo. |
| [`Reportes.tsx`](../src/pages/asignacion/Reportes.tsx#L30) | Los 4 botones de descarga en Excel. |
| [`HistorialPropuesta.tsx`](../src/pages/asignacion/HistorialPropuesta.tsx#L13) | Generada / Aprobada / Reabierta, con quién y cuándo. |
| [`Historial.tsx`](../src/pages/asignacion/Historial.tsx#L14) | Ajustes manuales, con quién, cuándo y motivo. |

### 2.2 `src/data`: la conexión con los datos

Cada archivo exporta una sola variable (por ejemplo `ofertas` o `asignacion`) con las operaciones que usan las pantallas.

Los módulos que usan las pantallas de coordinación y del estudiante definen además una **interfaz**:
- `RepositorioOferta`, `RepositorioDocentes`, `RepositorioEstudiantes` y `RepositorioAsignacion`;
- `InscripcionEstudiante`, `FechasCoordinacion` y `LecturaInscritos`.

Cada una tiene una clase que la implementa con Supabase. La variable exportada es una instancia de esa clase. Las
pantallas reciben la interfaz en el parámetro `fuente`, con la versión de Supabase como valor por defecto. Así las
pruebas pueden pasarles una clase en memoria, de [`enMemoria.ts`](../src/data/enMemoria.ts), que aplica las mismas
reglas de `src/lib`. Ver el [diagrama de clases](diagramas/clases.png).

| Archivo | Qué hace |
|---|---|
| [`autenticacion.ts`](../src/data/autenticacion.ts#L53) | Iniciar sesión, verificación en dos pasos, cerrar sesión. |
| [`estudiantes.ts`](../src/data/estudiantes.ts#L78) | Listar e importar estudiantes; llamar a las Edge Functions de cuentas. |
| [`inscripcion.ts`](../src/data/inscripcion.ts#L44) | Lo del estudiante (su oferta, sus preferencias, guardar) y las fechas de inscripción. |
| [`inscritos.ts`](../src/data/inscritos.ts#L19) | Qué eligió cada estudiante y qué centro tiene (pantalla Estudiantes). |
| [`oferta.ts`](../src/data/oferta.ts#L122) | Leer, editar y agregar centros. |
| [`docentes.ts`](../src/data/docentes.ts#L69) | Docentes líderes; crear, restablecer y quitar sus cuentas con la Edge Function [`cuentas-docentes`](../src/data/docentes.ts#L59). |
| [`misCentros.ts`](../src/data/misCentros.ts#L31) | Lo que ve el docente: sus centros y sus estudiantes. |
| [`asignacion.ts`](../src/data/asignacion.ts#L67) | Cargar la propuesta y llamar a las funciones que la guardan, ajustan, aprueban y reabren. |
| [`anoEscolar.ts`](../src/data/anoEscolar.ts#L12), [`paginas.ts`](../src/data/paginas.ts#L6) | Año escolar activo; lectura por páginas de 1000 filas. |
| [`grados.ts`](../src/data/grados.ts#L95) | Catálogo cerrado de grados y su normalización ("4°", "Cuarto" → `4`). |

### 2.3 `src/lib`: las reglas (se pueden probar sin internet)

| Archivo | Qué contiene |
|---|---|
| [`asignacion.ts`](../src/lib/asignacion.ts#L226) | **El algoritmo de asignación** (sección 5). |
| [`ajustes.ts`](../src/lib/ajustes.ts#L72) | Reglas de los ajustes manuales (no exceder cupos, motivo obligatorio). |
| [`propuesta.ts`](../src/lib/propuesta.ts#L29) | Traducción entre la propuesta de la app y las tablas de la base. |
| [`preescolar.ts`](../src/lib/preescolar.ts#L8) | Preescolar por salón. |
| [`oferta.ts`](../src/lib/oferta.ts#L43) | Reglas para editar y agregar centros. |
| [`docentes.ts`](../src/lib/docentes.ts#L46) | Reglas de docentes (nombres y correos sin repetir, crear cuenta, desactivar, eliminar). |
| [`misCentros.ts`](../src/lib/misCentros.ts#L59) | Pantalla del docente: agrupar y ordenar sus estudiantes por centro y armar el Excel. |
| [`inscripcion.ts`](../src/lib/inscripcion.ts#L36) | Inscripción abierta o cerrada, hora de Colombia, mensajes de error de la base. |
| [`acceso.ts`](../src/lib/acceso.ts#L42) | Qué pantalla corresponde a cada usuario; mensajes de inicio de sesión. |
| [`excel.ts`](../src/lib/excel.ts#L53) | Leer el Excel de estudiantes y descargar la plantilla. |
| [`reportes.ts`](../src/lib/reportes.ts#L130), [`excelReportes.ts`](../src/lib/excelReportes.ts#L42) | Contenido de los 4 reportes y su conversión a archivo Excel. |
| [`creacionCuentas.ts`](../src/lib/creacionCuentas.ts#L33) | Crear cuentas por lotes y armar las tarjetas. |
| [`inscritos.ts`](../src/lib/inscritos.ts#L19), [`paginacion.ts`](../src/lib/paginacion.ts#L19), [`textos.ts`](../src/lib/textos.ts#L7), [`descarga.ts`](../src/lib/descarga.ts#L5) | Ayudas: centros por estudiante, paginación, textos comunes, descarga de archivos. |
| [`supabase.ts`](../src/lib/supabase.ts#L13) | Crea el único cliente de Supabase. |

### 2.4 Otros archivos de `src` y de la raíz

| Archivo | Qué es |
|---|---|
| [`src/types.ts`](../src/types.ts#L18) | Los tipos de datos (Oferta, Estudiante, Propuesta…). Reflejan las tablas: campos en español ↔ columnas en inglés (`cupo` ↔ `capacity`). |
| [`src/index.css`](../src/index.css) | Estilos; todos los colores son variables de la paleta del escudo. |
| [`src/assets/escudo.png`](../src/assets/escudo.png) | Escudo oficial (autorizado por coordinación). |
| [`index.html`](../index.html) | Página base, favicon y modo claro. |

### 2.5 `supabase/migrations`: los cambios de la base de datos, en orden

Cada archivo es un cambio que ya se aplicó en Supabase. **Nunca se vuelven a ejecutar.** Las 9 tablas iniciales se
crearon en Supabase antes de usar migraciones, por eso no están aquí (ver [6.6](#66-lo-que-no-está-en-el-repositorio)).

| Migración | Qué agregó |
|---|---|
| [`…173246_allow_same_center_different_teacher`](../supabase/migrations/20261103173246_allow_same_center_different_teacher.sql#L7) | Un mismo centro puede tener varias ofertas con docentes distintos. |
| [`…173548_validate_student_preferences`](../supabase/migrations/20261103173548_validate_student_preferences.sql#L3) | Trigger que valida cada preferencia (activa, del año, autorizada para el grado). |
| [`…193756_cargar_oferta_2027`](../supabase/migrations/20261103193756_cargar_oferta_2027.sql#L13) | Catálogo cerrado de grados y la oferta 2027 del colegio. |
| [`…144533_complementos_auth_y_corridas`](../supabase/migrations/20261110144533_complementos_auth_y_corridas.sql#L15) | Vínculo estudiante↔cuenta, fechas de inscripción, propuestas (`assignment_runs`) e historial automático. |
| [`…145153_revocar_ejecucion_funciones_trigger`](../supabase/migrations/20261110145153_revocar_ejecucion_funciones_trigger.sql), [`…145424_validaciones_con_datos_completos`](../supabase/migrations/20261110145424_validaciones_con_datos_completos.sql#L4) | Nadie puede llamar las funciones de los triggers; validan con los datos completos. |
| [`…160552_politicas_rls`](../supabase/migrations/20261110160552_politicas_rls.sql#L6) | **Las políticas de seguridad** por rol y la función `mi_oferta()`. |
| [`…150047_guardar_mis_preferencias`](../supabase/migrations/20261120150047_guardar_mis_preferencias.sql#L4) | Guardar las 3 preferencias "todo o nada". |
| [`…172322_funciones_propuesta_asignacion`](../supabase/migrations/20261120172322_funciones_propuesta_asignacion.sql#L11) | Guardar, ajustar, aprobar y reabrir la propuesta. |
| [`…181445_validaciones_oferta_y_centro_activo`](../supabase/migrations/20261120181445_validaciones_oferta_y_centro_activo.sql#L6) | Solo se asigna a centros activos; reglas al editar la oferta. |
| [`…221545_historial_eventos_propuesta`](../supabase/migrations/20261120221545_historial_eventos_propuesta.sql#L6) | "Libro de actas" de la propuesta (generada, aprobada, reabierta). |
| [`…182236_cuentas_coordinacion`](../supabase/migrations/20261122182236_cuentas_coordinacion.sql#L1) | Correos de coordinación para mostrar quién hizo cada cambio. |
| [`…150156_crear_oferta`](../supabase/migrations/20261123150156_crear_oferta.sql#L11) | Agregar un centro "todo o nada". |
| [`…172419_cuentas_docentes`](../supabase/migrations/20261130172419_cuentas_docentes.sql#L8) | Cuentas de docentes: vínculo docente↔cuenta, correo único y las funciones de solo lectura del docente. |
| [`…163338_indice_unico_nombre_docente`](../supabase/migrations/20261211163338_indice_unico_nombre_docente.sql#L3) | Dos docentes no pueden tener el mismo nombre (sin importar mayúsculas ni espacios de más). |

### 2.6 `supabase/functions`: las Edge Functions

| Archivo | Qué hace |
|---|---|
| [`crear-cuentas/index.ts`](../supabase/functions/crear-cuentas/index.ts#L63) | Crea las cuentas de los estudiantes y devuelve las contraseñas una sola vez. |
| [`restablecer-contrasena/index.ts`](../supabase/functions/restablecer-contrasena/index.ts#L10) | Genera una contraseña nueva para un estudiante. |
| [`cuentas-docentes/index.ts`](../supabase/functions/cuentas-docentes/index.ts#L35) | Crea, restablece o quita la cuenta de un docente; devuelve la contraseña una sola vez. |
| [`_shared/coordinacion.ts`](../supabase/functions/_shared/coordinacion.ts#L33) | Comprueba que quien llama es coordinación con verificación en dos pasos. |
| [`_shared/cuentas.ts`](../supabase/functions/_shared/cuentas.ts#L49) | Código → identificador `.invalid`; generador de contraseñas. También lo usa el navegador. |
| [`_shared/cors.ts`](../supabase/functions/_shared/cors.ts#L14) | Solo responde a los orígenes permitidos (CORS). |
| [`../config.toml`](../supabase/config.toml#L431) | `verify_jwt = true`: sin sesión válida, Supabase rechaza la llamada antes de ejecutar el código. |

### 2.7 `scripts`, `ejemplos` y `docs`

| Archivo | Qué es |
|---|---|
| [`scripts/simulacion_2027.ts`](../scripts/simulacion_2027.ts#L281) | Simula la asignación 2027 con estudiantes ficticios (`npm run simulacion`). |
| [`scripts/prueba-login.mjs`](../scripts/prueba-login.mjs), [`scripts/prueba-funciones.mjs`](../scripts/prueba-funciones.mjs) | Pruebas manuales contra Supabase (la contraseña se pasa por variable, nunca en un archivo). |
| `ejemplos/estudiantes_prueba.xlsx` | Excel de prueba con estudiantes ficticios (56 filas válidas y 3 con errores). |
| [`docs/simulacion_2027.md`](simulacion_2027.md) | Resultado de la simulación: cupos que faltan por grado. |

### 2.8 Las pruebas

Están junto al código que prueban, con el mismo nombre y terminación `.test.ts` o `.test.tsx`:
- 14 archivos en `src/lib`;
- uno en `supabase/functions/_shared`;
- 5 pruebas de pantallas en `src/pages`, con sus datos ficticios en `src/pruebas/`.

Ver la [sección 8](#8-pruebas).

---

## 3. Trazabilidad: requisito de la carta → código

La carta del colegio (27 de octubre de 2026) pide lo siguiente. La columna "Respaldo en la base" indica la regla que
la base de datos aplica aunque alguien intentara saltarse la app.

| # | Requisito | Dónde se cumple en la app | Respaldo en la base |
|---|---|---|---|
| 1 | **Importar estudiantes desde Excel** (apellidos, nombres, código, grado, grupo, jornada) | [`leerExcelEstudiantes`](../src/lib/excel.ts#L53) revisa cada fila: [`columnasFaltantes`](../src/lib/excel.ts#L77), [`Falta`](../src/lib/excel.ts#L96) de cada campo, [`normalizarGrado`](../src/lib/excel.ts#L98), [`motivoCodigoInvalido`](../src/lib/excel.ts#L106), [`Código repetido`](../src/lib/excel.ts#L108) y [`ya está cargado`](../src/lib/excel.ts#L110). Se guarda con [`importar`](../src/data/estudiantes.ts#L97). Pantalla: [`confirmar`](../src/pages/AdminImportar.tsx#L123). | Código único por año (`UNIQUE (school_year_id, institutional_code)`, error [`23505`](../src/data/estudiantes.ts#L114)); grado del catálogo cerrado ([`students_grade_valido`](../supabase/migrations/20261103193756_cargar_oferta_2027.sql#L13)). |
| 2 | **Administrar la oferta**: línea, eje, nombre, docente líder, grados, "por definir" | Pantalla [`AdminOferta`](../src/pages/AdminOferta.tsx#L17); reglas [`errorCambioOferta`](../src/lib/oferta.ts#L43) y [`estadoOferta`](../src/lib/oferta.ts#L31) (activo / por definir / inactivo); agregar centros con [`errorNuevaOferta`](../src/lib/oferta.ts#L142) y [`crear`](../src/data/oferta.ts#L183); docentes en [`AdminDocentes`](../src/pages/AdminDocentes.tsx#L42). | Trigger [`validate_offering_update`](../supabase/migrations/20261120181445_validaciones_oferta_y_centro_activo.sql#L23) (cupo no menor que asignados, activo exige docente); función [`crear_oferta`](../supabase/migrations/20261123150156_crear_oferta.sql#L11). |
| 3 | **El estudiante no ve al docente líder** (ni el cupo) | El estudiante solo recibe [`OfertaPublica`](../src/types.ts#L34) (id, línea, eje, nombre), leída con [`miOferta`](../src/data/inscripcion.ts#L62). | La función [`mi_oferta`](../supabase/migrations/20261110160552_politicas_rls.sql#L42) solo devuelve esas columnas; la tabla de la oferta es [`Solo coordinación`](../supabase/migrations/20261110160552_politicas_rls.sql#L73). |
| 4 | **Elegir 3 centros en orden** | [`alternar`](../src/pages/SeleccionPreferencias.tsx#L110) (máximo 3, en el orden en que se tocan), [`mover`](../src/pages/SeleccionPreferencias.tsx#L114) (reordenar) y [`guardar`](../src/pages/SeleccionPreferencias.tsx#L123). | [`guardar_mis_preferencias`](../supabase/migrations/20261120150047_guardar_mis_preferencias.sql#L4): exactamente 3 (o menos si no hay), sin repetir, solo con la inscripción abierta, todo o nada. |
| 5 | **Solo centros autorizados para su grado** | [`mi_oferta`](../supabase/migrations/20261110160552_politicas_rls.sql#L42) ya filtra por grado y centros activos. | Trigger [`validate_student_preference`](../supabase/migrations/20261103173548_validate_student_preferences.sql#L3): rechaza un centro inactivo, de otro año o no autorizado. |
| 6 | **Preescolar sin selección; el centro lo definen sus docentes por salón** | El estudiante de preescolar ve un aviso ([`esPreescolar`](../src/pages/SeleccionPreferencias.tsx#L89)); coordinación elige por salón en [`Preescolar`](../src/pages/asignacion/Preescolar.tsx#L7) con [`errorCentroSalon`](../src/lib/preescolar.ts#L33); entran al algoritmo como [`fijadas`](../src/pages/asignacion/comun.ts#L22). | [`puedo_inscribirme`](../supabase/migrations/20261110160552_politicas_rls.sql#L23) excluye preescolar; `crear-cuentas` no les crea cuenta ([`PREESCOLAR`](../supabase/functions/crear-cuentas/index.ts#L100)). |
| 7 | **Asignación por rondas** (1.ª, 2.ª y 3.ª opción) | [`asignar`](../src/lib/asignacion.ts#L226), bucle de rondas en [`for (const ronda of RONDAS)`](../src/lib/asignacion.ts#L306). | — (el cálculo se hace en la app; la base valida el resultado, ver fila 9). |
| 8 | **Sorteo aleatorio distribuido entre grupos** | Sorteo con [`barajar`](../src/lib/asignacion.ts#L143) y semilla con [`crearGenerador`](../src/lib/asignacion.ts#L126); reparto proporcional por salón con [`repartirMayorResiduo`](../src/lib/asignacion.ts#L160). El salón incluye la jornada: [`grupo`](../src/pages/asignacion/comun.ts#L19). | La semilla y el reparto quedan guardados en `assignment_runs` ([`guardar_propuesta`](../supabase/migrations/20261120172322_funciones_propuesta_asignacion.sql#L11)). |
| 9 | **Cupo inicial de 35 por centro** | Oferta inicial con [`cupo: 35`](../scripts/ofertaInicial.ts#L64); "Agregar centro" propone [`35`](../src/pages/AgregarCentro.tsx#L45); el algoritmo nunca supera los [`libres`](../src/lib/asignacion.ts#L243). | Valor por defecto 35 y `CHECK (capacity > 0)` en `center_offerings`; trigger `validate_assignment_capacity` rechaza asignar a un centro lleno. |
| 10 | **Sin cupo → "pendiente"** | El algoritmo deja pendientes con motivo: [`sin_preferencias`](../src/lib/asignacion.ts#L286), [`sin_opciones_validas`](../src/lib/asignacion.ts#L299), [`sin_cupo`](../src/lib/asignacion.ts#L370) y [`preescolar_sin_asignar`](../src/lib/asignacion.ts#L281); textos en [`MOTIVOS`](../src/lib/textos.ts#L7); lista en [`Pendientes`](../src/pages/asignacion/Pendientes.tsx#L9). | `assignments.status = 'pending'` con `offering_id` vacío (restricción CHECK de la tabla). |
| 11 | **Ajustes de coordinación que no exceden cupos y quedan registrados** | [`validarAjuste`](../src/lib/ajustes.ts#L72) (el cupo se revisa en [`ocupados >= oferta.cupo`](../src/lib/ajustes.ts#L89) y el motivo en [`errorMotivo`](../src/lib/ajustes.ts#L22)); panel [`PanelAjuste`](../src/pages/asignacion/PanelAjuste.tsx#L8); historial en [`Historial`](../src/pages/asignacion/Historial.tsx#L14). | [`ajustar_asignacion`](../supabase/migrations/20261120172322_funciones_propuesta_asignacion.sql#L56) (solo en borrador, motivo de 5+ caracteres) + `validate_assignment_capacity` + trigger [`log_assignment_change`](../supabase/migrations/20261110144533_complementos_auth_y_corridas.sql#L48), que guarda quién, cuándo, de dónde a dónde y el motivo. |
| 12 | **Coordinación revisa y aprueba** (y puede reabrir) | [`BarraEstado`](../src/pages/asignacion/BarraEstado.tsx#L9); [`aprobar`](../src/data/asignacion.ts#L197) y [`reabrir`](../src/data/asignacion.ts#L203); historial en [`HistorialPropuesta`](../src/pages/asignacion/HistorialPropuesta.tsx#L13). | [`aprobar_propuesta`](../supabase/migrations/20261120172322_funciones_propuesta_asignacion.sql#L94), [`reabrir_propuesta`](../supabase/migrations/20261120172322_funciones_propuesta_asignacion.sql#L111), una sola aprobada por año ([`assignment_runs_una_aprobada`](../supabase/migrations/20261110144533_complementos_auth_y_corridas.sql#L29)) y el "libro de actas" [`log_assignment_run_event`](../supabase/migrations/20261120221545_historial_eventos_propuesta.sql#L31). |
| 13 | **Los 4 reportes en Excel**: por grupo con preferencias y asignación; por centro; por centro con 2.ª y 3.ª opción; pendientes | [`reportePorGrupo`](../src/lib/reportes.ts#L130), [`reportePorCentro`](../src/lib/reportes.ts#L211), [`reporteCentrosConOpciones`](../src/lib/reportes.ts#L212) y [`reportePendientes`](../src/lib/reportes.ts#L216); el archivo se arma en [`crearArchivoExcel`](../src/lib/excelReportes.ts#L42); botones en [`REPORTES`](../src/pages/asignacion/Reportes.tsx#L11). | Solo coordinación puede leer las asignaciones (RLS). |

---

## 4. Recorridos paso a paso

### 4.1 Un estudiante entra y guarda sus preferencias

| Paso | Qué pasa | Archivo y línea |
|---|---|---|
| 1 | Escribe su código y la contraseña de su tarjeta y pulsa **Ingresar**. | [`enviar`](../src/pages/Login.tsx#L17) → [`entrar`](../src/App.tsx#L71) |
| 2 | El código se convierte en un identificador interno, por ejemplo `2027a015@estudiantes.invalid`. Si el código no es válido, ni siquiera se consulta a Supabase. | [`usuarioAIdentificador`](../src/lib/acceso.ts#L30) → [`codigoAIdentificador`](../supabase/functions/_shared/cuentas.ts#L49) |
| 3 | Supabase Auth comprueba la contraseña. Si falla, el mensaje es siempre "Usuario o contraseña incorrectos." (no revela si el código existe). | [`signInWithPassword`](../src/data/autenticacion.ts#L56), [`MENSAJE_CREDENCIALES`](../src/lib/acceso.ts#L18) |
| 4 | Se lee el rol **desde el servidor** (no del navegador) y se decide la pantalla. | [`getUser`](../src/data/autenticacion.ts#L36) → [`decidirPantalla`](../src/lib/acceso.ts#L42) |
| 5 | La pantalla carga en paralelo su ficha, su oferta (solo su grado, sin docente ni cupo), sus preferencias y las fechas. | [`Promise.all`](../src/pages/SeleccionPreferencias.tsx#L37), [`miOferta`](../src/data/inscripcion.ts#L62) → [`mi_oferta`](../supabase/migrations/20261110160552_politicas_rls.sql#L42) |
| 6 | Si es de preescolar, ve un aviso y no elige. | [`esPreescolar`](../src/pages/SeleccionPreferencias.tsx#L89) |
| 7 | Toca los centros en orden y puede reordenarlos o quitarlos. | [`alternar`](../src/pages/SeleccionPreferencias.tsx#L110), [`mover`](../src/pages/SeleccionPreferencias.tsx#L114) |
| 8 | Pulsa **Guardar mis preferencias**. | [`guardar`](../src/pages/SeleccionPreferencias.tsx#L123) → [`guardarMisPreferencias`](../src/data/inscripcion.ts#L92) |
| 9 | La base revisa todo en una transacción: que la inscripción esté abierta, que sean 3 y sin repetir; borra las anteriores e inserta las nuevas. El trigger valida cada una. Si algo falla, no se guarda nada. | [`guardar_mis_preferencias`](../supabase/migrations/20261120150047_guardar_mis_preferencias.sql#L4), [`puedo_inscribirme`](../supabase/migrations/20261120150047_guardar_mis_preferencias.sql#L14), [`validate_student_preference`](../supabase/migrations/20261103173548_validate_student_preferences.sql#L3) |
| 10 | Si la base rechaza algo, su mensaje se muestra tal cual en español. | [`mensajeErrorBD`](../src/lib/inscripcion.ts#L134) |
| 11 | Cada 30 segundos la pantalla vuelve a leer las fechas: si la inscripción se cierra, pasa a solo lectura. | [`setInterval`](../src/pages/SeleccionPreferencias.tsx#L53), [`estadoInscripcion`](../src/lib/inscripcion.ts#L36) |

### 4.2 Coordinación crea cuentas (Edge Function `crear-cuentas`)

| Paso | Qué pasa | Archivo y línea |
|---|---|---|
| 1 | En Estudiantes → Salones y cuentas, pulsa **Crear cuentas** de un salón (o a todos los que no tienen). | [`crearCuentas`](../src/pages/AdminImportar.tsx#L142) |
| 2 | Los estudiantes se envían en lotes de 200, uno tras otro. Si un lote falla, se conservan las tarjetas ya creadas. | [`crearEnLotes`](../src/lib/creacionCuentas.ts#L33), [`TAMANO_LOTE`](../src/lib/creacionCuentas.ts#L11) |
| 3 | El navegador llama a la Edge Function con la sesión de coordinación (nunca con la clave secreta). | [`functions.invoke`](../src/data/estudiantes.ts#L129) |
| 4 | Supabase rechaza la llamada si no hay una sesión válida (`verify_jwt`). | [`verify_jwt = true`](../supabase/config.toml#L431) |
| 5 | La función comprueba **quién llama** antes de leer nada: debe ser coordinación con verificación en dos pasos. La decisión la toma la base con `es_coordinacion()`. | [`esCoordinacion`](../supabase/functions/crear-cuentas/index.ts#L68) → [`esCoordinacion`](../supabase/functions/_shared/coordinacion.ts#L33) |
| 6 | Valida la lista de ids (enteros, sin repetir, máximo 200). | [`leerIds`](../supabase/functions/crear-cuentas/index.ts#L38) |
| 7 | Solo ahora usa el cliente de administrador (clave secreta, que vive en el servidor) y lee los estudiantes. | [`clienteAdministrador`](../supabase/functions/crear-cuentas/index.ts#L78) → [`clienteAdministrador`](../supabase/functions/_shared/coordinacion.ts#L50) |
| 8 | Omite inactivos, quienes ya tienen cuenta y preescolar. | [`is_active`](../supabase/functions/crear-cuentas/index.ts#L98), [`PREESCOLAR`](../supabase/functions/crear-cuentas/index.ts#L100) |
| 9 | Genera una contraseña aleatoria y crea el usuario con rol `estudiante` (el usuario no puede cambiar su rol). | [`generarContrasena`](../supabase/functions/crear-cuentas/index.ts#L114), [`createUser`](../supabase/functions/crear-cuentas/index.ts#L115), [`app_metadata`](../supabase/functions/crear-cuentas/index.ts#L119) |
| 10 | Vincula la cuenta con el estudiante. Si no puede, borra la cuenta recién creada. | [`vinculo`](../supabase/functions/crear-cuentas/index.ts#L138), [`deleteUser`](../supabase/functions/crear-cuentas/index.ts#L145) |
| 11 | Devuelve las contraseñas **una sola vez**. No se guardan en la base ni en el navegador. | [`responderJson`](../supabase/functions/crear-cuentas/index.ts#L165) |
| 12 | La pantalla muestra las tarjetas para imprimir; avisa antes de cerrar porque las contraseñas no se pueden volver a ver. | [`armarTarjetas`](../src/lib/creacionCuentas.ts#L122), [`TarjetasCuentas`](../src/pages/TarjetasCuentas.tsx#L23), [`beforeunload`](../src/pages/TarjetasCuentas.tsx#L31) |

Restablecer una contraseña sigue el mismo esquema en
[`restablecer-contrasena`](../supabase/functions/restablecer-contrasena/index.ts#L10), que además se niega a cambiar
la contraseña de una cuenta que no sea de estudiante ([`rol`](../supabase/functions/restablecer-contrasena/index.ts#L44)).

### 4.3 Coordinación genera, ajusta y aprueba la propuesta

| Paso | Qué pasa | Archivo y línea |
|---|---|---|
| 1 | La pantalla carga del año activo: estudiantes activos, oferta, preferencias y la propuesta más reciente con su historial. | [`cargar`](../src/data/asignacion.ts#L77) |
| 2 | (Preescolar) Elige el centro de cada salón. | [`cambiarCentroSalon`](../src/pages/AdminAsignacion.tsx#L56) → [`elegirCentroSalon`](../src/data/asignacion.ts#L143) |
| 3 | Pulsa **Generar propuesta**. Se vuelven a leer los datos y se ejecuta el algoritmo en el navegador. | [`generar`](../src/pages/AdminAsignacion.tsx#L86), [`asignar(prepararEntrada(…))`](../src/pages/AdminAsignacion.tsx#L91) |
| 4 | El resultado se traduce al formato de la base (origen, ronda y motivo de cada estudiante). | [`aJsonPropuesta`](../src/lib/propuesta.ts#L29) |
| 5 | Se guarda en una sola transacción: la base rechaza si ya hay una aprobada, borra las asignaciones del año, crea la propuesta en **borrador** y guarda las nuevas. Los triggers revisan grado, cupo y centro activo de cada una. | [`guardarPropuesta`](../src/data/asignacion.ts#L154) → [`guardar_propuesta`](../supabase/migrations/20261120172322_funciones_propuesta_asignacion.sql#L11) |
| 6 | Revisa el resumen, los pendientes y la ocupación. | [`ResumenPropuesta`](../src/pages/asignacion/ResumenPropuesta.tsx#L7), [`Pendientes`](../src/pages/asignacion/Pendientes.tsx#L9) |
| 7 | Ajusta un estudiante: elige otro centro (solo activos, autorizados y con cupo) y escribe el motivo. | [`centrosParaAjuste`](../src/pages/asignacion/PanelAjuste.tsx#L16), [`validarAjuste`](../src/pages/asignacion/PanelAjuste.tsx#L28) |
| 8 | La base aplica el ajuste y el trigger lo anota en el historial con quién, cuándo y por qué. | [`ajustar`](../src/data/asignacion.ts#L165) → [`ajustar_asignacion`](../supabase/migrations/20261120172322_funciones_propuesta_asignacion.sql#L56), [`app.change_reason`](../supabase/migrations/20261120172322_funciones_propuesta_asignacion.sql#L82), [`log_assignment_change`](../supabase/migrations/20261110144533_complementos_auth_y_corridas.sql#L48) |
| 9 | Pulsa **Aprobar propuesta** y confirma. Solo se aprueba la más reciente en borrador. | [`aprobar`](../src/pages/AdminAsignacion.tsx#L109) → [`aprobar_propuesta`](../supabase/migrations/20261120172322_funciones_propuesta_asignacion.sql#L94) |
| 10 | Si hace falta corregir, **Reabrir** con motivo la devuelve a borrador. | [`reabrir`](../src/pages/AdminAsignacion.tsx#L119) → [`reabrir_propuesta`](../supabase/migrations/20261120172322_funciones_propuesta_asignacion.sql#L111) |
| 11 | Cada generación, aprobación y reapertura queda en el "libro de actas", que nadie puede editar. | [`log_assignment_run_event`](../supabase/migrations/20261120221545_historial_eventos_propuesta.sql#L31), [`HistorialPropuesta`](../src/pages/asignacion/HistorialPropuesta.tsx#L13) |

### 4.4 Se descarga un reporte

| Paso | Qué pasa | Archivo y línea |
|---|---|---|
| 1 | En Asignación → Reportes, pulsa **Descargar Excel** en uno de los 4 reportes. | [`descargar`](../src/pages/asignacion/Reportes.tsx#L35) |
| 2 | Una función pura arma el contenido: hojas, columnas y filas, con el título, el estado (BORRADOR o aprobada) y la fecha. | [`r.crear`](../src/pages/asignacion/Reportes.tsx#L40) → p. ej. [`reportePorGrupo`](../src/lib/reportes.ts#L130), [`filaTitulo`](../src/lib/reportes.ts#L87), [`nombreArchivo`](../src/lib/reportes.ts#L93) |
| 3 | La librería de Excel se descarga solo en este momento (carga diferida). | [`import('../../lib/excelReportes')`](../src/pages/asignacion/Reportes.tsx#L45) |
| 4 | Se crea el archivo: una hoja por grupo o por centro, encabezado verde claro, filtros y anchos de columna calculados. | [`crearArchivoExcel`](../src/lib/excelReportes.ts#L42), [`addWorksheet`](../src/lib/excelReportes.ts#L49), [`autoFilter`](../src/lib/excelReportes.ts#L84) |
| 5 | El navegador descarga el archivo, por ejemplo `reporte_por_grupo_2027-01-20_BORRADOR.xlsx`. | [`descargarReporte`](../src/lib/excelReportes.ts#L97) → [`descargarArchivo`](../src/lib/descarga.ts#L5) |

Todo se hace en el navegador: el reporte no pasa por ningún servidor adicional.

### 4.5 Un docente recibe su cuenta y consulta sus centros

Esta función no estaba en la carta; se agregó en la semana 5 para que cada docente líder vea sus estudiantes.

| Paso | Qué pasa | Archivo y línea |
|---|---|---|
| 1 | En Docentes, coordinación escribe el correo institucional del docente (editar) y pulsa **Crear cuenta**. Solo se puede si está activo, tiene correo y no tiene cuenta. | [`pedirCrearCuenta`](../src/pages/AdminDocentes.tsx#L129) → [`errorCrearCuenta`](../src/lib/docentes.ts#L93) |
| 2 | El navegador llama a la Edge Function con la sesión de coordinación. | [`operarCuenta`](../src/pages/AdminDocentes.tsx#L137) → [`cuentaDocente`](../src/data/docentes.ts#L58) |
| 3 | La función comprueba que quien llama es coordinación con aal2, valida el pedido y vuelve a revisar al docente. | [`esCoordinacion`](../supabase/functions/cuentas-docentes/index.ts#L40), [`leerPedido`](../supabase/functions/cuentas-docentes/index.ts#L24), [`is_active`](../supabase/functions/cuentas-docentes/index.ts#L66) |
| 4 | Crea el usuario con el correo del docente, una contraseña aleatoria y el rol `docente`, y lo une al docente. Si no puede unirlo, borra la cuenta recién creada. | [`createUser`](../supabase/functions/cuentas-docentes/index.ts#L71), [`rol: 'docente'`](../supabase/functions/cuentas-docentes/index.ts#L75), [`auth_user_id`](../supabase/functions/cuentas-docentes/index.ts#L92) |
| 5 | La pantalla muestra una tarjeta con el correo y la contraseña, una sola vez. | [`tarjetaDocente`](../src/pages/AdminDocentes.tsx#L35), [`TarjetasCuentas`](../src/pages/TarjetasCuentas.tsx#L23) |
| 6 | El docente entra con su correo y su contraseña, sin segundo paso; el rol lo lleva a su pantalla. | [`e.rol === 'docente'`](../src/lib/acceso.ts#L45) → [`case 'docente'`](../src/App.tsx#L95) |
| 7 | La pantalla pide tres funciones de la base que lo identifican por su sesión: quién es, sus centros y sus estudiantes. | [`cargarMisCentros`](../src/data/misCentros.ts#L31) → [`mi_docente_id`](../supabase/migrations/20261130172419_cuentas_docentes.sql#L23), [`mis_centros_docente`](../supabase/migrations/20261130172419_cuentas_docentes.sql#L31), [`mis_estudiantes_docente`](../supabase/migrations/20261130172419_cuentas_docentes.sql#L61) |
| 8 | Los estudiantes llegan **solo si la propuesta más reciente del año está aprobada**; antes, ve el aviso «La asignación todavía no está aprobada». | [`= 'approved'`](../supabase/migrations/20261130172419_cuentas_docentes.sql#L78), [`AVISO_ESTADO`](../src/lib/misCentros.ts#L44) |
| 9 | Cada centro se abre al tocarlo; la lista se ordena por salón y apellidos y se descarga en Excel. | [`TarjetaCentro`](../src/pages/MisCentros.tsx#L79), [`agruparPorCentro`](../src/lib/misCentros.ts#L59), [`libroDocente`](../src/lib/misCentros.ts#L77) |

Restablecer la contraseña o quitar la cuenta usa la misma función, que se niega a tocar una cuenta que no tenga el rol
docente ([`rol !== 'docente'`](../supabase/functions/cuentas-docentes/index.ts#L117)). Al quitarla, el docente se conserva pero ya no puede entrar
([`deleteUser`](../supabase/functions/cuentas-docentes/index.ts#L135)).

---

## 5. El algoritmo de asignación, con un ejemplo

### 5.1 La idea en palabras

1. **Primero se respetan los fijos** (preescolar por salón): ocupan cupo antes de cualquier sorteo.
2. **Se revisan las opciones** de cada estudiante: se ignoran las de centros inactivos, no autorizados para su grado o
   repetidas. Quien no tiene ninguna válida queda pendiente.
3. **Ronda 1**: todos piden su 1.ª opción. En cada centro, si caben todos, entran todos. Si hay más solicitudes que
   cupos, **se sortea**.
4. **Ronda 2 y ronda 3**: igual, con la 2.ª y la 3.ª opción, solo para quienes aún no tienen centro. Una opción
   compite **solo** en la ronda de su posición.
5. Quien termina sin centro queda **pendiente** con su motivo.

**Sorteo justo y auditable:**
- **Semilla**: el sorteo usa un generador de números aleatorios que, con la misma semilla, produce exactamente el
  mismo resultado. La semilla se guarda; así cualquiera puede repetir el sorteo y comprobarlo.
- **Reparto proporcional por salón**: si en un centro hay que sortear, los cupos se reparten entre los salones en
  proporción a cuántos de cada salón lo pidieron. Así un salón grande no se queda con todo por azar.

### 5.2 Ejemplo pequeño

Datos ficticios: dos centros de 4.°, **Robótica** (cupo 2) y **Pintura** (cupo 2); siete estudiantes de los salones
4A y 4B. Semilla `2027`, con reparto proporcional.

| Estudiante | Salón | 1.ª opción | 2.ª opción |
|---|---|---|---|
| A1 | 4A | Robótica | Pintura |
| A2 | 4A | Robótica | Pintura |
| A3 | 4A | Robótica | Pintura |
| B1 | 4B | Robótica | Pintura |
| B2 | 4B | Pintura | Robótica |
| B3 | 4B | Robótica | — |
| B4 | 4B | — | — |

**Antes de las rondas.** B4 no registró preferencias, así que queda pendiente por "No registró preferencias".

**Ronda 1.**
- *Pintura*: solo la pide B2 y hay 2 cupos. Entra directo.
- *Robótica*: la piden 5 (A1, A2, A3, B1, B3) y hay 2 cupos, así que hay sorteo con reparto proporcional:
  - 4A pidió 3 → parte entera de 2 × 3 / 5 = **1**, y sobra un residuo de 1;
  - 4B pidió 2 → parte entera de 2 × 2 / 5 = **0**, y sobra un residuo de 4;
  - queda 1 cupo sin repartir, que va al salón de **mayor residuo**: 4B. Resultado: 4A recibe 1 y 4B recibe 1.
  - Se sortea dentro de cada salón: ganan **A3** (de 4A) y **B3** (de 4B).

**Ronda 2.** Siguen sin centro A1, A2 y B1. Los tres piden Pintura como 2.ª opción, y a Pintura le queda 1 cupo:
- 4A pidió 2 → parte entera de 1 × 2 / 3 = 0, residuo 2;
- 4B pidió 1 → parte entera de 1 × 1 / 3 = 0, residuo 1;
- el cupo va a 4A (mayor residuo) y en el sorteo de 4A gana **A2**.

**Resultado:**

| Estudiante | Resultado |
|---|---|
| A3, B3 | Robótica (1.ª opción, por sorteo) |
| B2 | Pintura (1.ª opción, directa) |
| A2 | Pintura (2.ª opción, por sorteo) |
| A1, B1 | Pendientes: "Sin cupo en sus opciones" |
| B4 | Pendiente: "No registró preferencias" |

Este ejemplo se ejecutó con el código real. Repetido con la misma semilla, da exactamente el mismo resultado.

### 5.3 Dónde está cada parte

| Parte | Dónde |
|---|---|
| Entrada principal | [`asignar`](../src/lib/asignacion.ts#L226). Si no hay semilla, se crea una al azar con el generador seguro del navegador: [`generarSemilla`](../src/lib/asignacion.ts#L138). |
| Generador con semilla (mulberry32) | [`crearGenerador`](../src/lib/asignacion.ts#L126), usado en [`crearGenerador(semilla)`](../src/lib/asignacion.ts#L231). |
| Orden fijo de los datos (resultado reproducible) | [`ordena todo`](../src/lib/asignacion.ts#L237): ofertas por id y estudiantes por código. |
| Paso 1: asignaciones fijadas | [`Asignaciones fijadas`](../src/lib/asignacion.ts#L245) |
| Paso 2: opciones válidas y primeros pendientes | [`Opciones válidas`](../src/lib/asignacion.ts#L274); revisión de cada opción en [`valida`](../src/lib/asignacion.ts#L292) |
| Paso 3: las rondas | [`for (const ronda of RONDAS)`](../src/lib/asignacion.ts#L306); las rondas son [`RONDAS`](../src/lib/asignacion.ts#L196) |
| Sin sorteo (caben todos) | [`aspirantes.length <= disponibles`](../src/lib/asignacion.ts#L325) |
| Sorteo | [`via = 'sorteo'`](../src/lib/asignacion.ts#L332); barajar con [`barajar`](../src/lib/asignacion.ts#L143) (Fisher–Yates) |
| Reparto proporcional por salón | [`proporcionalPorGrupo`](../src/lib/asignacion.ts#L336) → [`repartirMayorResiduo`](../src/lib/asignacion.ts#L160) (método del mayor residuo, solo con enteros) |
| Sorteo simple (sin reparto) | [`barajar(aspirantes, aleatorio)`](../src/lib/asignacion.ts#L355) |
| Registro de cada sorteo (para auditoría) | [`sorteos.push`](../src/lib/asignacion.ts#L358) |
| Paso 4: pendientes por falta de cupo | [`sin_cupo`](../src/lib/asignacion.ts#L370) |
| El salón incluye la jornada (4A mañana ≠ 4A tarde) | [`grupo`](../src/pages/asignacion/comun.ts#L19) |

El núcleo del sorteo cabe en pocas líneas
([`src/lib/asignacion.ts`](../src/lib/asignacion.ts#L344), fragmento):

```ts
const cuotas = repartirMayorResiduo(
  disponibles,
  claves.map((clave) => ({ clave, solicitudes: porGrupo.get(clave)!.length })),
  aleatorio,
);
// …
ganadores = claves.flatMap((clave) =>
  barajar(porGrupo.get(clave)!, aleatorio).slice(0, cuotas.get(clave)!));
```

### 5.4 Preescolar

Coordinación elige un centro por salón de preescolar. Esos estudiantes entran como
[`fijadas`](../src/pages/asignacion/comun.ts#L22), ocupan cupo **antes** de las rondas y no participan en el sorteo.
Si un salón de preescolar no tiene centro elegido, sus estudiantes quedan pendientes con el motivo
[`preescolar_sin_asignar`](../src/lib/asignacion.ts#L281).

---

## 6. Base de datos

### 6.1 Las tablas

| Tabla | Para qué sirve |
|---|---|
| `school_years` | Años escolares. Exactamente uno está activo. Guarda las fechas de apertura y cierre de la inscripción. |
| `students` | Estudiantes del año: código, apellidos, nombres, grado, grupo, jornada, si está activo y su cuenta (`auth_user_id`). |
| `teachers` | Docentes líderes: nombre, correo institucional (opcional, único), si está activo y su cuenta (`auth_user_id`). |
| `interest_centers` | El catálogo de centros: nombre, línea de formación y eje. |
| `center_offerings` | La **oferta** de un año: centro + docente + cupo + activo. Un centro puede tener varias ofertas con docentes distintos. |
| `offering_grades` | Qué grados puede atender cada oferta. |
| `student_preferences` | Las 3 opciones de cada estudiante, con su posición (1, 2 o 3). |
| `assignment_runs` | Cada propuesta generada: semilla, reparto proporcional, borrador/aprobada y quién la creó, aprobó o reabrió. |
| `assignments` | El centro de cada estudiante en la propuesta (o pendiente), con su origen (algoritmo, preescolar o manual). |
| `assignment_history` | Historial automático de cada cambio de una asignación: antes, después, quién y motivo. |
| `assignment_run_events` | "Libro de actas" de la propuesta: generada, aprobada, reabierta. Solo lo escribe un trigger. |

### 6.2 Diagrama entidad-relación

```mermaid
erDiagram
  school_years ||--o{ students : "tiene"
  school_years ||--o{ center_offerings : "ofrece"
  school_years ||--o{ assignment_runs : "genera"
  interest_centers ||--o{ center_offerings : "se ofrece como"
  teachers |o--o{ center_offerings : "dirige"
  center_offerings ||--o{ offering_grades : "autoriza"
  students ||--o{ student_preferences : "elige"
  center_offerings ||--o{ student_preferences : "es elegida en"
  students ||--o| assignments : "recibe"
  center_offerings |o--o{ assignments : "recibe"
  assignment_runs |o--o{ assignments : "contiene"
  assignments |o--o{ assignment_history : "cambios"
  students |o--o{ assignment_history : "de"
  assignment_runs |o--o{ assignment_run_events : "actas"

  school_years {
    bigint id PK
    int year
    bool is_active
    timestamptz enrollment_opens_at
    timestamptz enrollment_closes_at
  }
  students {
    bigint id PK
    bigint school_year_id FK
    text institutional_code
    text grade
    text school_group
    text school_shift
    uuid auth_user_id
  }
  center_offerings {
    bigint id PK
    bigint school_year_id FK
    bigint center_id FK
    bigint teacher_id FK
    int capacity
    bool is_active
  }
  student_preferences {
    bigint student_id FK
    bigint offering_id FK
    smallint preference_rank
  }
  assignments {
    bigint student_id FK
    bigint offering_id FK
    bigint run_id FK
    text status
    text origin
    smallint preference_rank
  }
  teachers {
    bigint id PK
    text full_name
    text email
    bool is_active
    uuid auth_user_id
  }
  assignment_runs {
    bigint id PK
    bigint seed
    bool proportional_by_group
    text status
  }
```

Reglas importantes de las tablas:
- Un código institucional no se repite dentro del mismo año.
- Cada estudiante tiene como máximo una asignación (`UNIQUE (student_id)` en `assignments`).
- Una preferencia no se repite ni por centro ni por posición (`UNIQUE (student_id, offering_id)` y
  `UNIQUE (student_id, preference_rank)`).
- Una asignación "asignada" siempre tiene centro, y una "pendiente" nunca lo tiene.
- Solo puede haber **una** propuesta aprobada por año
  ([`assignment_runs_una_aprobada`](../supabase/migrations/20261110144533_complementos_auth_y_corridas.sql#L29)).
- Dos docentes no pueden tener el mismo nombre, sin importar mayúsculas ni espacios de más
  ([`teachers_nombre_unico`](../supabase/migrations/20261211163338_indice_unico_nombre_docente.sql#L3)); las tildes las
  revisa la aplicación ([`claveDocente`](../src/lib/docentes.ts#L32)). Tampoco se repite el correo de un docente.

### 6.3 Triggers (reglas automáticas)

Un trigger se ejecuta solo cuando alguien inserta o cambia una fila, y puede rechazar el cambio.

| Trigger (tabla) | Cuándo | Qué valida o hace |
|---|---|---|
| `check_student_preference` (`student_preferences`) | Antes de guardar una preferencia | Que el estudiante esté activo y que el centro exista, esté activo, sea del mismo año y esté autorizado para su grado. Función [`validate_student_preference`](../supabase/migrations/20261103173548_validate_student_preferences.sql#L3). |
| `check_assignment_grade` (`assignments`) | Antes de guardar una asignación | Que el centro esté autorizado para el grado del estudiante. Función `validate_assignment_grade` (del esquema base). |
| `check_assignment_capacity` (`assignments`) | Antes de guardar una asignación | Que el centro no esté lleno, también al cambiar un pendiente. Función `validate_assignment_capacity` (del esquema base). |
| `check_assignment_active_offering` (`assignments`) | Antes de guardar una asignación | Que el centro esté activo. Función [`validate_assignment_active_offering`](../supabase/migrations/20261120181445_validaciones_oferta_y_centro_activo.sql#L6). |
| `log_assignment_change` (`assignments`) | Después de cambiar una asignación | Anota en `assignment_history`: antes, después, quién (`auth.uid()`) y el motivo. Función [`log_assignment_change`](../supabase/migrations/20261110144533_complementos_auth_y_corridas.sql#L48). |
| `check_offering_update` (`center_offerings`) | Antes de editar una oferta | El cupo no baja de los asignados; no se desactiva un centro con asignados; activo exige docente. Función [`validate_offering_update`](../supabase/migrations/20261120181445_validaciones_oferta_y_centro_activo.sql#L23). |
| `log_assignment_run_event` (`assignment_runs`) | Al crear una propuesta o cambiar su estado | Escribe "generada", "aprobada" o "reabierta" en el libro de actas. Función [`log_assignment_run_event`](../supabase/migrations/20261120221545_historial_eventos_propuesta.sql#L31). |

Las funciones de los triggers son `security definer` (revisan con los datos completos, sin depender de lo que la
persona puede ver) y nadie puede llamarlas directamente
([`validaciones_con_datos_completos`](../supabase/migrations/20261110145424_validaciones_con_datos_completos.sql#L4)).

### 6.4 Funciones RPC (operaciones que llama la app)

| Función | Quién | Qué hace y qué valida |
|---|---|---|
| [`mi_oferta`](../supabase/migrations/20261110160552_politicas_rls.sql#L42) | Estudiante | Su oferta: solo centros activos de su grado y año, **sin** docente ni cupo. |
| [`guardar_mis_preferencias`](../supabase/migrations/20261120150047_guardar_mis_preferencias.sql#L4) | Estudiante | Guarda sus opciones todo o nada: registro existente, inscripción abierta, cantidad exacta y sin repetidos. |
| [`guardar_propuesta`](../supabase/migrations/20261120172322_funciones_propuesta_asignacion.sql#L11) | Coordinación | Reemplaza la propuesta en borrador; rechaza si ya hay una aprobada o si incluye estudiantes de otro año. |
| [`ajustar_asignacion`](../supabase/migrations/20261120172322_funciones_propuesta_asignacion.sql#L56) | Coordinación | Cambia el centro de un estudiante: solo en borrador y con motivo de al menos 5 caracteres. |
| [`aprobar_propuesta`](../supabase/migrations/20261120172322_funciones_propuesta_asignacion.sql#L94) | Coordinación | Aprueba solo la propuesta más reciente en borrador. |
| [`reabrir_propuesta`](../supabase/migrations/20261120172322_funciones_propuesta_asignacion.sql#L111) | Coordinación | Devuelve a borrador una aprobada, con motivo. |
| [`crear_oferta`](../supabase/migrations/20261123150156_crear_oferta.sql#L11) | Coordinación | Agrega un centro: reutiliza el centro con el mismo nombre (sin importar tildes ni mayúsculas) o lo crea; valida textos, grados, cupo, docente activo y repetidos. |
| [`mis_centros_docente`](../supabase/migrations/20261130172419_cuentas_docentes.sql#L31) | Docente | Sus ofertas del año activo, con el estado de la propuesta (sin propuesta, borrador o aprobada). |
| [`mis_estudiantes_docente`](../supabase/migrations/20261130172419_cuentas_docentes.sql#L61) | Docente | Los estudiantes asignados a sus ofertas (apellidos, nombres, grado, grupo, jornada), solo con la propuesta aprobada. |
| [`cuentas_coordinacion`](../supabase/migrations/20261122182236_cuentas_coordinacion.sql#L1) | Coordinación | Id y correo de las cuentas de coordinación (para mostrar quién hizo cada cambio). |
| [`es_coordinacion`](../supabase/migrations/20261110160552_politicas_rls.sql#L6), [`es_estudiante`](../supabase/migrations/20261110160552_politicas_rls.sql#L12), [`mi_estudiante_id`](../supabase/migrations/20261110160552_politicas_rls.sql#L17), [`puedo_inscribirme`](../supabase/migrations/20261110160552_politicas_rls.sql#L23), [`es_docente`](../supabase/migrations/20261130172419_cuentas_docentes.sql#L17), [`mi_docente_id`](../supabase/migrations/20261130172419_cuentas_docentes.sql#L23) | Uso interno | Ayudas de las políticas: rol, nivel de verificación, ficha propia, docente propio y si la inscripción está abierta. |

Todas las funciones de coordinación son `security invoker` (se ejecutan con los permisos de quien llama, así que las
políticas RLS también aplican) y empiezan comprobando `es_coordinacion()`. Ninguna se puede llamar sin sesión.
Las del estudiante y del docente (`mi_oferta`, `mis_centros_docente`, `mis_estudiantes_docente`) son `security definer`:
leen tablas que esa persona no puede ver, pero solo devuelven sus propios datos.

`es_coordinacion()` exige **dos cosas** del token de la sesión
([`politicas_rls.sql`](../supabase/migrations/20261110160552_politicas_rls.sql#L6), fragmento):

```sql
create function public.es_coordinacion() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'rol', '') = 'coordinacion'
     and coalesce(auth.jwt() ->> 'aal', '') = 'aal2';
$$;
```

### 6.5 Políticas RLS: quién ve qué

RLS está activo en las 11 tablas. Sin sesión no se puede leer ni escribir nada: a `anon` se le
[`revoke all`](../supabase/migrations/20261110160552_politicas_rls.sql#L57).

| Tabla | Sin sesión | Estudiante | Coordinación (con aal2) |
|---|---|---|---|
| `school_years` | — | Lee ([`Usuarios con sesión ven los años escolares`](../supabase/migrations/20261110160552_politicas_rls.sql#L61)) | Todo ([`Coordinación administra los años escolares`](../supabase/migrations/20261110160552_politicas_rls.sql#L63)) |
| `students` | — | Solo **su** fila ([`Estudiante ve su propia fila`](../supabase/migrations/20261110160552_politicas_rls.sql#L92)) | Todo ([`Coordinación administra estudiantes`](../supabase/migrations/20261110160552_politicas_rls.sql#L89)) |
| `student_preferences` | — | Ve las suyas ([`Estudiante ve sus preferencias`](../supabase/migrations/20261110160552_politicas_rls.sql#L98)); registra, cambia o borra **solo con la inscripción abierta** ([`Estudiante registra sus preferencias`](../supabase/migrations/20261110160552_politicas_rls.sql#L100)) | Todo ([`Coordinación administra preferencias`](../supabase/migrations/20261110160552_politicas_rls.sql#L95)) |
| `teachers`, `interest_centers`, `center_offerings`, `offering_grades` | — | **Nada** (su oferta le llega solo por `mi_oferta()`) | Todo ([`Solo coordinación`](../supabase/migrations/20261110160552_politicas_rls.sql#L67)) |
| `assignments`, `assignment_runs` | — | **Nada** (el estudiante no ve su asignación) | Todo ([`Solo coordinación`](../supabase/migrations/20261110160552_politicas_rls.sql#L79)) |
| `assignment_history` | — | Nada | Solo lectura ([`Coordinación consulta el historial`](../supabase/migrations/20261110160552_politicas_rls.sql#L86)) |
| `assignment_run_events` | — | Nada | Solo lectura; nadie puede escribir a mano ([`revoke all`](../supabase/migrations/20261120221545_historial_eventos_propuesta.sql#L21)) |

Coordinación con sesión pero **sin** la verificación en dos pasos (aal1) no ve nada de lo anterior: todas las
políticas de coordinación usan `es_coordinacion()`, que exige aal2.

El **docente** no puede leer ninguna tabla directamente (para RLS es como un estudiante sin fila propia). Todo lo que
ve le llega por `mis_centros_docente()` y `mis_estudiantes_docente()` (sección 6.4), sin el código ni las preferencias
de los estudiantes.

### 6.6 El esquema base y `supabase/esquema/`

Las 9 tablas del esquema base y dos funciones antiguas (`validate_assignment_grade` y
`validate_assignment_capacity`) se crearon directamente en Supabase antes de empezar a usar migraciones. Las
migraciones de este repositorio solo las **modifican** y agregan lo demás.

Por eso el repositorio guarda también una **foto completa** del esquema en
[`supabase/esquema/`](../supabase/esquema/LEEME.md), tomada el 11 de diciembre de 2026, con los datos de la oferta.
Con esos dos archivos se reconstruye la base en un proyecto nuevo, y la reconstrucción se probó. Las copias de
seguridad se hacen con [`scripts/copia-de-seguridad.sh`](../scripts/copia-de-seguridad.sh); ver el
[manual de operación](manual-de-operacion.md).

---

## 7. Seguridad

### 7.1 Inicio de sesión con código y el dominio `.invalid`

- Supabase Auth necesita un "correo". El código del estudiante se convierte en un identificador interno con el dominio
  reservado `.invalid` ([`DOMINIO_ESTUDIANTES`](../supabase/functions/_shared/cuentas.ts#L5),
  [`codigoAIdentificador`](../supabase/functions/_shared/cuentas.ts#L49)). Ese dominio está reservado por un estándar
  de internet (RFC 2606): nunca puede ser un correo real, así que no se envían correos ni se pide el correo de
  menores.
- Docentes y coordinación entran con su correo (se distingue porque tiene "@": [`usuarioAIdentificador`](../src/lib/acceso.ts#L30)).
- El mensaje de error es siempre el mismo, para no revelar qué códigos existen:
  [`MENSAJE_CREDENCIALES`](../src/lib/acceso.ts#L18).
- No hay registro público: las cuentas de estudiantes y de docentes las crea coordinación (secciones 4.2 y 4.5).
- La sesión se guarda en `sessionStorage`: se cierra al cerrar la pestaña, útil en computadores compartidos
  ([`storage`](../src/lib/supabase.ts#L22)).

### 7.2 Verificación en dos pasos (coordinación)

- Coordinación necesita, además de la contraseña, un código de 6 dígitos de una app autenticadora (TOTP).
- La primera vez se activa con un código QR ([`prepararActivacion`](../src/data/autenticacion.ts#L105),
  [`mfa.enroll`](../src/data/autenticacion.ts#L115)); después se verifica cada vez
  ([`verificarCodigo`](../src/data/autenticacion.ts#L88), [`challengeAndVerify`](../src/data/autenticacion.ts#L80)).
- Qué pantalla se muestra según el nivel: [`decidirPantalla`](../src/lib/acceso.ts#L42) (fragmento):

```ts
if (e.rol === 'estudiante') return 'estudiante';
if (e.rol === 'docente') return 'docente';
if (e.rol !== 'coordinacion') return 'sin-permisos';
if (e.aalActual === 'aal2') return 'coordinacion';
// aal1: si ya tiene un factor verificado, Supabase indica que puede subir a aal2.
return e.aalSiguiente === 'aal2' ? 'verificar-codigo' : 'activar-verificacion';
```

- Esto es solo la interfaz. La protección real está en la base: sin aal2, `es_coordinacion()` es falso y RLS no deja
  ver nada (sección 6.5).

### 7.3 RLS: la última barrera

Aunque alguien modificara la app en su navegador, la base solo entrega lo que las políticas permiten (sección 6.5).
Las reglas de negocio importantes están repetidas en triggers y funciones (secciones 6.3 y 6.4).

### 7.4 Claves

| Clave | Dónde está | Qué permite |
|---|---|---|
| **Publicable** (`VITE_SUPABASE_PUBLISHABLE_KEY`) | En el navegador (se lee en [`obtenerSupabase`](../src/lib/supabase.ts#L17)) y en las variables de Cloudflare | Nada por sí sola: todo pasa por RLS y la sesión. |
| **Secreta** | Solo dentro de las Edge Functions, como variable de entorno del servidor ([`leerClave`](../supabase/functions/_shared/coordinacion.ts#L11)) | Saltarse RLS. Se usa solo después de comprobar que quien llama es coordinación. |

Ninguna clave está escrita en el código. `.env.local` (con la URL y la clave publicable para trabajar en el
computador) está excluido del repositorio en `.gitignore`.

### 7.5 Edge Functions

- `verify_jwt = true` ([`config.toml`](../supabase/config.toml#L431)): Supabase rechaza la llamada si no trae una
  sesión válida.
- Lo primero que hace cada función es [`esCoordinacion`](../supabase/functions/_shared/coordinacion.ts#L33), que
  pregunta a la base con el token de quien llama ([`es_coordinacion`](../supabase/functions/_shared/coordinacion.ts#L41)).
  Un estudiante o alguien sin aal2 recibe 403.
- Las contraseñas nunca se escriben en los registros del servidor; solo se cuentan
  ([`console.log`](../supabase/functions/crear-cuentas/index.ts#L163)).

### 7.6 CORS

Las Edge Functions solo responden a los sitios autorizados en el secreto `ORIGENES_PERMITIDOS`
([`origenesPermitidos`](../supabase/functions/_shared/cors.ts#L7),
[`encabezadosCors`](../supabase/functions/_shared/cors.ts#L14)): el sitio publicado y el computador de desarrollo.
Las vistas previas de Cloudflare quedan fuera a propósito.

### 7.7 Contraseñas de estudiantes y docentes

- 10 caracteres de un alfabeto sin caracteres confusos (sin 0/O/o ni 1/l/I):
  [`ALFABETO_CONTRASENA`](../supabase/functions/_shared/cuentas.ts#L13).
- Generadas con el generador seguro del sistema y **sin sesgo** (descarta los valores que harían más probables unas
  letras que otras): [`contrasenaUniforme`](../supabase/functions/_shared/cuentas.ts#L84),
  [`limite`](../supabase/functions/_shared/cuentas.ts#L86).
- Siempre tienen minúscula, mayúscula y dígito: [`cumpleRequisitos`](../supabase/functions/_shared/cuentas.ts#L59).
- Se entregan **una sola vez** en las tarjetas y no se guardan en la base ni en el navegador. Las de los docentes usan
  el mismo generador.

### 7.8 Datos de menores (Ley 1581 de 2012)

- Solo se guardan los datos que pide la carta (código, nombres, grado, grupo, jornada). No se pide el correo de los
  estudiantes. Del docente se pide su correo institucional solo para crear su cuenta.
- El docente ve únicamente los estudiantes de sus centros, con la asignación aprobada, sin su código ni sus
  preferencias.
- El estudiante no ve su asignación, ni al docente, ni el cupo (secciones 6.4 y 6.5).
- Los reportes recuerdan que contienen datos de menores ([`Ley 1581`](../src/pages/asignacion/Reportes.tsx#L83)).
- Las pruebas usan solo datos ficticios.

---

## 8. Pruebas

### 8.1 Qué se prueba

242 pruebas automáticas, todas pasan. No necesitan internet ni Supabase. Son de dos tipos:
- 226 prueban las **reglas puras**;
- 16 prueban las **pantallas** con clases en memoria.

**Reglas puras:**

| Archivo | Pruebas | Qué cubre |
|---|---|---|
| [`asignacion.test.ts`](../src/lib/asignacion.test.ts) | 15 | Rondas, sorteo, semilla repetible, reparto proporcional, pendientes y sus motivos. |
| [`ajustes.test.ts`](../src/lib/ajustes.test.ts) | 11 | No exceder cupos, motivo obligatorio, centros disponibles para ajustar. |
| [`propuesta.test.ts`](../src/lib/propuesta.test.ts) | 19 | Traducción app ↔ base, historiales y "quién". |
| [`preescolar.test.ts`](../src/lib/preescolar.test.ts) | 3 | Preescolar por salón. |
| [`reportes.test.ts`](../src/lib/reportes.test.ts) | 18 | Contenido de los 4 reportes, títulos, BORRADOR y nombres de archivo. |
| [`excelReportes.test.ts`](../src/lib/excelReportes.test.ts) | 5 | El archivo Excel generado (anchos, altos, hojas). |
| [`inscripcion.test.ts`](../src/lib/inscripcion.test.ts) | 28 | Inscripción abierta/cerrada, hora de Colombia, validación de fechas, mensajes de error. |
| [`acceso.test.ts`](../src/lib/acceso.test.ts) | 29 | Código o correo → identificador, pantalla según rol (también docente) y nivel, mensajes de inicio de sesión. |
| [`cuentas.test.ts`](../supabase/functions/_shared/cuentas.test.ts) | 27 | Generador de contraseñas (requisitos, alfabeto, sin sesgo) y códigos válidos. |
| [`creacionCuentas.test.ts`](../src/lib/creacionCuentas.test.ts) | 19 | Lotes de 200, resumen de resultados, tarjetas. |
| [`oferta.test.ts`](../src/lib/oferta.test.ts) | 20 | Editar y agregar centros. |
| [`docentes.test.ts`](../src/lib/docentes.test.ts) | 18 | Nombres y correos sin repetir, crear cuenta, desactivar y eliminar. |
| [`misCentros.test.ts`](../src/lib/misCentros.test.ts) | 6 | Pantalla del docente: agrupar y ordenar sus estudiantes, Excel y avisos. |
| [`inscritos.test.ts`](../src/lib/inscritos.test.ts) | 4 | Centros que eligió cada estudiante y su centro asignado. |
| [`paginacion.test.ts`](../src/lib/paginacion.test.ts) | 4 | Paginación de tablas. |

**Pantallas** (React Testing Library sobre jsdom). Cada prueba monta la pantalla real con una clase de
[`enMemoria.ts`](../src/data/enMemoria.ts) en el parámetro `fuente` y la usa como lo haría una persona: tocar,
escribir y leer los mensajes.

| Archivo | Pruebas | Qué cubre |
|---|---|---|
| [`SeleccionPreferencias.test.tsx`](../src/pages/SeleccionPreferencias.test.tsx) | 4 | Elegir y guardar; inscripción cerrada (solo lectura); error de conexión al guardar; preescolar. |
| [`AdminDocentes.test.tsx`](../src/pages/AdminDocentes.test.tsx) | 5 | Agregar; nombre repetido; no desactivar a quien dirige un centro activo; desactivar; tarjeta de la cuenta. |
| [`AdminOferta.test.tsx`](../src/pages/AdminOferta.test.tsx) | 2 | No desactivar un centro con asignados; cambiar el cupo. |
| [`AdminImportar.test.tsx`](../src/pages/AdminImportar.test.tsx) | 3 | Conteos; crear cuentas y ver las tarjetas; cerrar la inscripción. |
| [`AdminAsignacion.test.tsx`](../src/pages/AdminAsignacion.test.tsx) | 2 | Generar y aprobar; misma semilla, mismo resultado. |

### 8.2 Cómo ejecutarlas

```bash
npm test          # las 242 pruebas (Vitest)
npx tsc -b        # revisa los tipos de TypeScript
npm run lint      # revisa el estilo del código (oxlint)
```

### 8.3 Pruebas contra Supabase

Lo que vive en la base (políticas, triggers, funciones) se probó contra Supabase con cuentas de prueba y consultas que
simulan cada rol. Hay dos scripts para repetir pruebas manuales; la contraseña se pasa solo por una variable de
entorno, nunca en un archivo:

```bash
PRUEBA_PASSWORD='…' node --env-file=.env.local scripts/prueba-login.mjs
PRUEBA_PASSWORD='…' node --env-file=.env.local scripts/prueba-funciones.mjs
```

---

## 9. Cómo ejecutar y publicar

### 9.1 Requisitos

- Node.js 22 o 24 y npm.
- Un archivo `.env.local` en la raíz con dos variables (sus valores están en el panel de Supabase; **nunca** se suben
  al repositorio):
  - `VITE_SUPABASE_URL`: la dirección del proyecto;
  - `VITE_SUPABASE_PUBLISHABLE_KEY`: la clave **publicable** (nunca la secreta).

### 9.2 Comandos

```bash
npm install                      # instala las dependencias
npm run dev                      # app en http://localhost:5173 (inicio de sesión real)
npm run build                    # revisa los tipos y genera la carpeta dist/
npm run simulacion               # simulación 2027 con estudiantes ficticios
```

### 9.3 Publicación (autodespliegue)

1. Se sube un cambio a la rama `main` de GitHub (`git push`).
2. Cloudflare Pages lo detecta, ejecuta `npm run build` y publica la carpeta `dist/` en
   `https://centros-interes-sfa.pages.dev`, en uno o dos minutos.
3. En Cloudflare están configuradas `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` y `NODE_VERSION`. Nunca se
   agrega allí la clave secreta.

Las Edge Functions se publican aparte, con la herramienta de Supabase
(`npx supabase functions deploy crear-cuentas`, `restablecer-contrasena` y `cuentas-docentes`).

### 9.4 Lo que nunca se hace

- **`supabase db push` ni `supabase db reset`**: las migraciones ya están aplicadas; `db reset` borraría los datos y
  `db push` intentaría aplicarlas otra vez.
- Usar datos reales de estudiantes en pruebas.
- Escribir claves o contraseñas en el código o en archivos del repositorio.

---

## 10. Glosario

| Término | Significado |
|---|---|
| **aal1 / aal2** | Nivel de seguridad de una sesión. aal1 = solo contraseña; aal2 = contraseña + código de la app autenticadora. Coordinación necesita aal2. |
| **Clave publicable / secreta** | La publicable puede ir en el navegador porque no da acceso sin sesión. La secreta salta las políticas y solo vive en el servidor. |
| **CORS** | Regla del navegador que decide qué sitios pueden llamar a un servidor. Las Edge Functions solo aceptan los sitios autorizados. |
| **Edge Function** | Pequeño programa que corre en el servidor de Supabase. Aquí: crear, restablecer y quitar cuentas de estudiantes y docentes. |
| **Fisher–Yates** | Forma estándar de barajar una lista de modo que todos los órdenes sean igual de probables. |
| **JWT (token)** | Credencial firmada que el navegador envía en cada pedido. Dice quién es la persona, su rol y su nivel (aal). |
| **Mayor residuo** | Método para repartir cupos en proporción: cada grupo recibe la parte entera y los cupos que sobran van a los grupos con mayor sobrante. |
| **Mermaid** | Lenguaje para dibujar diagramas con texto; GitHub los muestra como imágenes. |
| **Migración** | Archivo SQL que cambia la estructura de la base. Se aplica una sola vez y queda registrado. |
| **RLS** (Row Level Security) | Seguridad por filas: la base decide, para cada fila, si la persona la puede ver o cambiar. |
| **RPC** | Función de la base de datos que la app llama por su nombre (por ejemplo, `guardar_propuesta`). |
| **Semilla** | Número que inicia el generador aleatorio. Con la misma semilla y los mismos datos, el sorteo da el mismo resultado. |
| **`security invoker` / `security definer`** | Si una función de la base se ejecuta con los permisos de quien la llama (invoker) o con los de su dueño (definer). |
| **TOTP** | Código de 6 dígitos que cambia cada 30 segundos en una app autenticadora (Google o Microsoft Authenticator). |
| **Transacción ("todo o nada")** | Grupo de cambios que se guardan juntos o no se guarda ninguno. |
| **Trigger** | Regla de la base que se ejecuta sola al insertar o cambiar una fila, y puede rechazar el cambio. |
| **`.invalid`** | Dominio reservado por un estándar de internet que nunca corresponde a un correo real. |
