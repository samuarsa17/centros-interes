# Centros de Interés — I.E. San Francisco de Asís

Aplicación web para la inscripción y asignación de estudiantes a los Centros de Interés.
Práctica de Tecnología en Desarrollo de Software (UNAB).

> **Estado: prototipo de la semana 1.** Funciona con **datos ficticios en memoria**.
> Todavía **no** está conectado a Supabase (se conectará cuando la seguridad y la autenticación estén listas).

## Qué incluye (semana 1 de la carta)

| Requisito | Dónde está |
|---|---|
| Diseño de la interfaz | `src/pages/` + `src/index.css` (adaptable a computador y celular) |
| Oferta de Centros de Interés cargada | `src/data/ofertaInicial.ts` (26 centros, 6 "por definir") |
| Administración de la oferta (editar, agregar, filtrar) | `src/pages/AdminOferta.tsx` |
| Importación de estudiantes desde Excel, con validación | `src/pages/AdminImportar.tsx` + `src/lib/excel.ts` |
| Formulario de selección de 3 preferencias | `src/pages/SeleccionPreferencias.tsx` |
| Diseño de la base de datos | Supabase (9 tablas) + `supabase/migrations/` |

## Cómo ejecutarlo en tu computador

Requisitos: [Node.js](https://nodejs.org) 20 o superior.

```bash
npm install      # instala las dependencias (solo la primera vez)
npm run dev      # abre la app en http://localhost:5173
npm run build    # genera la versión para publicar en la carpeta dist/
```

Cuentas de demostración (contraseña `demo2027`):
- Coordinación: `coordinacion`
- Estudiantes: `DEMO-01` (4°), `DEMO-02` (1°), `DEMO-03` (7°), `DEMO-04` (Transición), `DEMO-05` (10°)

Para probar la importación usa `ejemplos/estudiantes_prueba.xlsx`: tiene 56 filas correctas y 3 con errores a propósito.

## Organización del código

```
src/
  types.ts              Tipos de datos (reflejan las tablas de Supabase)
  data/
    grados.ts           Lista cerrada de grados, paquetes y normalización ("Cuarto" → "4")
    ofertaInicial.ts    Oferta entregada por el colegio
    repositorio.ts      CAPA DE DATOS: hoy simulada; mañana Supabase
  lib/excel.ts          Lectura/validación del Excel y plantilla
  pages/                Pantallas
supabase/migrations/    SQL para la base de datos (revisar antes de aplicar)
```

**Idea clave:** las pantallas solo llaman a `repositorio`. Para conectar Supabase se escribe una nueva
implementación de la interfaz `Repositorio` y no hay que tocar las pantallas.

## Reglas de privacidad ya aplicadas en la interfaz

- El estudiante **no ve** al docente líder ni el cupo (tipo `OfertaPublica`).
- El estudiante solo ve centros **activos** y **autorizados para su grado**.
- Preescolar no selecciona: ve un mensaje de que su docente asigna el centro.
- El inicio de sesión responde lo mismo si el código no existe o si la contraseña es incorrecta.
- No hay datos reales de estudiantes en el código.

## Pendiente (siguientes semanas)

- Autenticación real (código institucional + contraseña) con Supabase Auth y políticas RLS.
- Conectar `repositorio` a Supabase.
- Algoritmo de asignación, cupos, revisión de coordinación y reportes en Excel (semana 2).

## Nota sobre dependencias

Se usa **ExcelJS** para leer y escribir Excel. `npm audit` reporta avisos moderados en librerías internas
de ExcelJS que solo se usan en servidores Node (manejo de archivos comprimidos en disco); no afectan al
navegador. La versión de SheetJS (`xlsx`) publicada en npm tiene vulnerabilidades sin corregir, por eso no se usa.
