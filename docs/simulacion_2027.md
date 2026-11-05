# Simulación 2027 — asignación a Centros de Interés

> **Datos 100 % ficticios** (apellidos "SIMULADO", códigos SIM-0001…). Generado el 05/11/2026, 10:11 con `npm run simulacion`.

## Parámetros

- Proyección de la carta: 29 salones (1 de Prejardín, 1 de Jardín, 1 de Transición, 3 de 1°, 3 de 2°, 2 de 3°, 2 de 4°, 2 de 5°, 3 de 6°, 3 de 7°, 2 de 8°, 2 de 9°, 2 de 10°, 2 de 11°).
- 32 estudiantes por salón → **928 estudiantes**. Grupos A y C en la mañana, B en la tarde.
- Archivo: `ejemplos/simulacion_2027.xlsx`, importado con la misma función de la app (928 filas válidas, 0 con error).
- Preferencias: 3 por estudiante, válidas para su grado, guardadas con la validación de la app. Semilla de preferencias 20270101.
  Centros más populares: Robótica ×4, Microfútbol ×4, Asisbot ×2 (los demás ×1).
- Preescolar: cada salón asignado a un centro de preescolar distinto (no eligen).
- Algoritmo con **reparto proporcional por salón**; semillas del sorteo: 2027, 1105, 31415.

## Escenario A — oferta actual

### Oferta frente a demanda

| Paquete | Estudiantes | Centros activos | Cupos | Diferencia |
|---|---|---|---|---|
| Preescolar | 96 | 4 | 140 | ✅ sobran 44 |
| 1° | 96 | 3 | 105 | ✅ sobran 9 |
| 2°–3° | 160 | 4 | 140 | ❌ faltan 20 |
| 4°–5° | 128 | 5 | 175 | ✅ sobran 47 |
| 6°–11° | 448 | 4 | 140 | ❌ faltan 308 |

### Resultado con la semilla 2027

| Paquete | Estudiantes | Cupos | 1.ª opción | 2.ª opción | 3.ª opción | Preescolar | Pendientes | Centros llenos |
|---|---|---|---|---|---|---|---|---|
| Preescolar | 96 | 140 | 0 (0 %) | 0 | 0 | 96 | 0 | — |
| 1° | 96 | 105 | 96 (100 %) | 0 | 0 | 0 | 0 | Telón de los Sueños |
| 2°–3° | 160 | 140 | 137 (86 %) | 3 | 0 | 0 | 20 | Biodiversidad y Medio Ambiente, Danza Folclórica, Creaciones Literarias, Matemáticas Recreativas |
| 4°–5° | 128 | 175 | 103 (80 %) | 11 | 14 | 0 | 0 | Robótica, Microfútbol |
| 6°–11° | 448 | 140 | 140 (31 %) | 0 | 0 | 0 | 308 | Tiktokiando, Asisbot, Microfútbol, Miradas que transforman |

**Total:** 928 estudiantes · 1.ª opción 476 (51 %) · 2.ª 14 · 3.ª 14 · preescolar 96 · **pendientes 328 (35 %)** · sorteos realizados: 10.

### Estabilidad con 3 semillas (2027, 1105, 31415)

| Paquete | 1.ª / 2.ª / 3.ª / pend. (semilla 2027) | 1.ª / 2.ª / 3.ª / pend. (semilla 1105) | 1.ª / 2.ª / 3.ª / pend. (semilla 31415) | Variación 1.ª (máx − mín) | Variación pendientes (máx − mín) |
|---|---|---|---|---|---|
| Preescolar | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 | 0 | 0 |
| 1° | 96 / 0 / 0 / 0 | 96 / 0 / 0 / 0 | 96 / 0 / 0 / 0 | 0 | 0 |
| 2°–3° | 137 / 3 / 0 / 20 | 137 / 3 / 0 / 20 | 137 / 3 / 0 / 20 | 0 | 0 |
| 4°–5° | 103 / 11 / 14 / 0 | 103 / 9 / 16 / 0 | 103 / 11 / 14 / 0 | 0 | 0 |
| 6°–11° | 140 / 0 / 0 / 308 | 140 / 0 / 0 / 308 | 140 / 0 / 0 / 308 | 0 | 0 |

**Totales entre semillas:** 1.ª opción 476 (variación 0) · pendientes 328 (variación 0).

**¿Cambia el sorteo a quién le toca?** En la ronda 1 entran siempre `mínimo(cupo, solicitudes)` por centro, así que *cuántos* obtienen su 1.ª opción no depende de la semilla; la semilla decide *quiénes*. Estudiantes con un resultado distinto al de la semilla 2027: semilla 1105 → 233 (25 %) · semilla 31415 → 242 (26 %).

### Verificaciones automáticas

| Verificación | Semilla 2027 | Semilla 1105 | Semilla 31415 |
|---|---|---|---|
| Ningún centro excede su cupo | ✅ 26 centros revisados | ✅ 26 centros revisados | ✅ 26 centros revisados |
| Cada estudiante aparece exactamente una vez | ✅ 928 de 928 estudiantes | ✅ 928 de 928 estudiantes | ✅ 928 de 928 estudiantes |
| Nadie quedó en un centro inactivo o no autorizado para su grado | ✅ 600 asignaciones revisadas | ✅ 600 asignaciones revisadas | ✅ 600 asignaciones revisadas |

### Tiempo del algoritmo

- Semilla 2027: 5.6 ms
- Semilla 1105: 3.5 ms
- Semilla 31415: 2.8 ms

## Escenario B — hipotético: centros "por definir" activos

> Solo dentro de la simulación: los centros "por definir" se activan con "Docente simulado (hipotético)". La oferta de la app no cambia.

### Oferta frente a demanda

| Paquete | Estudiantes | Centros activos | Cupos | Diferencia |
|---|---|---|---|---|
| Preescolar | 96 | 4 | 140 | ✅ sobran 44 |
| 1° | 96 | 3 | 105 | ✅ sobran 9 |
| 2°–3° | 160 | 4 | 140 | ❌ faltan 20 |
| 4°–5° | 128 | 5 | 175 | ✅ sobran 47 |
| 6°–11° | 448 | 10 | 350 | ❌ faltan 98 |

### Resultado con la semilla 2027

| Paquete | Estudiantes | Cupos | 1.ª opción | 2.ª opción | 3.ª opción | Preescolar | Pendientes | Centros llenos |
|---|---|---|---|---|---|---|---|---|
| Preescolar | 96 | 140 | 0 (0 %) | 0 | 0 | 96 | 0 | — |
| 1° | 96 | 105 | 96 (100 %) | 0 | 0 | 0 | 0 | Telón de los Sueños |
| 2°–3° | 160 | 140 | 137 (86 %) | 3 | 0 | 0 | 20 | Biodiversidad y Medio Ambiente, Danza Folclórica, Creaciones Literarias, Matemáticas Recreativas |
| 4°–5° | 128 | 175 | 103 (80 %) | 11 | 14 | 0 | 0 | Robótica, Microfútbol |
| 6°–11° | 448 | 350 | 252 (56 %) | 72 | 20 | 0 | 104 (59 con cupo libre en su grado) | Tiktokiando, Asisbot, Microfútbol, Miradas que transforman, Teatro, Bilingüismo, Ambiental, Juegos Mentales, Estadística, laboratorio, otros |

**Total:** 928 estudiantes · 1.ª opción 588 (63 %) · 2.ª 86 · 3.ª 34 · preescolar 96 · **pendientes 124 (13 %)** · sorteos realizados: 15.

### Estabilidad con 3 semillas (2027, 1105, 31415)

| Paquete | 1.ª / 2.ª / 3.ª / pend. (semilla 2027) | 1.ª / 2.ª / 3.ª / pend. (semilla 1105) | 1.ª / 2.ª / 3.ª / pend. (semilla 31415) | Variación 1.ª (máx − mín) | Variación pendientes (máx − mín) |
|---|---|---|---|---|---|
| Preescolar | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 | 0 | 0 |
| 1° | 96 / 0 / 0 / 0 | 96 / 0 / 0 / 0 | 96 / 0 / 0 / 0 | 0 | 0 |
| 2°–3° | 137 / 3 / 0 / 20 | 137 / 3 / 0 / 20 | 137 / 3 / 0 / 20 | 0 | 0 |
| 4°–5° | 103 / 11 / 14 / 0 | 103 / 9 / 16 / 0 | 103 / 11 / 14 / 0 | 0 | 0 |
| 6°–11° | 252 / 72 / 20 / 104 | 252 / 75 / 20 / 101 | 252 / 72 / 18 / 106 | 0 | 5 |

**Totales entre semillas:** 1.ª opción 588 (variación 0) · pendientes 121–126 (variación 5).

**¿Cambia el sorteo a quién le toca?** En la ronda 1 entran siempre `mínimo(cupo, solicitudes)` por centro, así que *cuántos* obtienen su 1.ª opción no depende de la semilla; la semilla decide *quiénes*. Estudiantes con un resultado distinto al de la semilla 2027: semilla 1105 → 208 (22 %) · semilla 31415 → 213 (23 %).

### Verificaciones automáticas

| Verificación | Semilla 2027 | Semilla 1105 | Semilla 31415 |
|---|---|---|---|
| Ningún centro excede su cupo | ✅ 26 centros revisados | ✅ 26 centros revisados | ✅ 26 centros revisados |
| Cada estudiante aparece exactamente una vez | ✅ 928 de 928 estudiantes | ✅ 928 de 928 estudiantes | ✅ 928 de 928 estudiantes |
| Nadie quedó en un centro inactivo o no autorizado para su grado | ✅ 804 asignaciones revisadas | ✅ 807 asignaciones revisadas | ✅ 802 asignaciones revisadas |

### Tiempo del algoritmo

- Semilla 2027: 2.5 ms
- Semilla 1105: 2.8 ms
- Semilla 31415: 2.2 ms

## Puntos para la coordinación

- **Escenario A — oferta actual:** en 2°–3° faltan 20 cupos (≈ 1 centro más de 35 cupos); en 6°–11° faltan 308 cupos (≈ 9 centros más de 35 cupos).
- **Escenario B — hipotético: centros "por definir" activos:** en 2°–3° faltan 20 cupos (≈ 1 centro más de 35 cupos); en 6°–11° faltan 98 cupos (≈ 3 centros más de 35 cupos).
  - Pendientes que **sí** tienen cupo libre en su grado (se resuelven con ajustes manuales): 6°–11°: 59.
- Cuáles centros abrir o qué cupos ampliar lo decide el colegio; esta simulación solo muestra cuántos cupos faltan.

## Tiempos totales

- Generar el Excel: 560 ms
- Importarlo y validarlo: 114 ms
- Preparar los 2 escenarios y ejecutar 6 asignaciones: 70 ms
