# Registro de validaciones

**Aplicación web de inscripción y asignación a Centros de Interés** · I.E. San Francisco de Asís
Practicante: Samuel Arévalo Sánchez (UNAB) · Tutora: Meredy Siza Moreno

La revisión y la aprobación del proyecto se hicieron en **reuniones** con la tutora y con la coordinación del
colegio. Este registro reúne, en orden, lo que se presentó y lo que se aprobó en cada una. Lo que no se decidió en
una reunión, como las pruebas, también queda anotado. Las fechas y decisiones salen de la bitácora del proyecto y
del historial del repositorio.

> **Antes de firmar:** el practicante debe confirmar cada fecha y anotar en la columna «Participantes» quién
> asistió. Lo que no corresponda se corrige o se tacha.

| # | Fecha (2026) | Tipo | Participantes | Qué se presentó | Qué se decidió o aprobó |
|---|---|---|---|---|---|
| 1 | 27 oct | Documento | Coordinación del colegio | Carta del colegio con los requisitos. | Requisitos oficiales: importar estudiantes, administrar la oferta, preferencias, preescolar sin selección, asignación por rondas con sorteo y cupo de 35, ajustes y aprobación, 4 reportes, entrega con manual y copia de seguridad. Plan de 4 semanas. |
| 2 | 3 nov | Reunión, entrega 1 | | Base de datos, oferta 2027 cargada, importación desde Excel y formulario de preferencias (prototipo). | Se acepta la oferta 2027 tal como está. Un mismo centro puede tener varias ofertas con docentes distintos. Las preferencias se validan también en la base de datos. |
| 3 | 9 nov | Reunión, entrega 2 | | Algoritmo por rondas con sorteo, cupos, ajustes manuales, aprobación, los 4 reportes y la simulación 2027 (928 estudiantes ficticios). | Se aprueba la **alternativa A** de inicio de sesión: el estudiante entra con su código y una contraseña impresa; las cuentas las crea coordinación; no hay registro público; la verificación en dos pasos es obligatoria para coordinación. Se informa que faltan cupos en 6.° a 11.° (308 en la simulación). |
| 4 | 10 nov | Revisión de diseño | | Esquema de seguridad: roles, políticas RLS y fechas de inscripción. | Se aprueban las políticas por rol. El estudiante **no** ve su asignación. Coordinación solo opera con el segundo paso. |
| 5 | 18 nov | Reunión y pruebas | | Inicio de sesión real con verificación en dos pasos y el sitio publicado en Cloudflare Pages. | Pasan las 6 pruebas manuales del inicio de sesión. Queda publicado `centros-interes-sfa.pages.dev`. |
| 6 | 20 nov | Reunión | | Todas las pantallas conectadas a la base real: estudiantes y cuentas, inscripción, oferta, asignación y reportes. | Se aprueba la **paleta de colores del escudo**. Se aprueban la reapertura de la propuesta con motivo y el historial de la propuesta. Pruebas con la base real superadas. |
| 7 | 21 nov | Reunión | | Pantalla «Docentes» y el estilo común de las pantallas de coordinación. | Se aprueban la pantalla Docentes y que en Oferta el docente se elija de una lista. El icono «Eliminar» va en rojo. El índice contra nombres de docentes repetidos se aprueba para después de la limpieza. La limpieza de datos de prueba se hace al final. |
| 8 | 22 nov | Revisión | | Centros que eligió cada estudiante y «N de M ya eligieron» por salón. Historiales con el correo de quien hizo cada cambio. | Aprobado. |
| 9 | 23 nov | Reunión, entrega 4 | | «Agregar centro» y el escudo en la app. | Coordinación **autoriza el uso del escudo oficial**. Se aprueba «Agregar centro» (13 de 13 casos probados en la base real). |
| 10 | 30 nov | Reunión | | Propuesta de cuentas para docentes líderes. | El docente entra con su **correo institucional**, **sin** verificación en dos pasos. Ve la lista de estudiantes **solo con la propuesta aprobada**: apellidos, nombres, grado, grupo y jornada, sin código ni preferencias. Puede descargarla en Excel. La contraseña se entrega en una tarjeta. |
| 11 | 1 dic | Prueba | | Cuentas de docente contra la base real. | Crear la cuenta, entrar como docente y ver sus centros con sus estudiantes: funciona. |
| 12 | 2 dic | Publicación | | Unión de `Develop` a `main`. | Se publica la versión con las cuentas de docentes y sin el modo demostración. |
| 13 | 4 dic | Indicación académica | Coordinación del programa académico | Organización del repositorio. | El archivo de contexto del asistente (`CLAUDE.md`) sale del repositorio. Se prueba en el sitio publicado el seguimiento por salón y coincide con la base. |
| 14 | 10 dic | Reunión | | Cierre: repositorio y seguridad de las cuentas. | El repositorio **no** se traslada, porque el colegio no tendrá cuenta de GitHub; el código se entrega comprimido. Se recomienda al colegio activar la verificación en dos pasos en la cuenta institucional de Supabase. |
| 15 | 11 dic | Reunión y entrega | | Limpieza de datos de prueba, índice de nombres de docentes, revisión de la coordinación académica, documento técnico, manuales, diagramas y copia de seguridad. | Se aprueba y ejecuta la limpieza: la base queda solo con la oferta del colegio. Se aplica el índice único de nombres de docentes. Se entregan los documentos pedidos en la revisión. |

## Firmas

Con su firma, quienes participaron confirman que las decisiones registradas corresponden a lo acordado en las
reuniones.

| | Nombre | Firma | Fecha |
|---|---|---|---|
| Practicante | Samuel Arévalo Sánchez | | |
| Tutora | Meredy Siza Moreno | | |
| Coordinación de la I.E. San Francisco de Asís | | | |
