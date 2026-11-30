// SIMULACIÓN A ESCALA REAL de la proyección 2027 (carta del colegio).
// TODOS LOS DATOS SON FICTICIOS: apellidos "SIMULADO ####", códigos SIM-0001…
//
// Uso:  npm run simulacion                     (32 estudiantes por salón)
//       npm run simulacion -- --por-salon 35
//
// Pasos:
//   1. Genera ejemplos/simulacion_2027.xlsx.
//   2. Lo importa con la MISMA función de la app (leerExcelEstudiantes).
//   3. Genera preferencias válidas (algunos centros más populares) y las revisa con las
//      MISMAS reglas del trigger de la base de datos. Preescolar: centro por salón (errorCentroSalon).
//   4. Ejecuta el algoritmo con reparto proporcional por salón, con 3 semillas.
//   5. Verifica cupos, que nadie aparezca dos veces y que nadie quede en un centro no autorizado.
//   6. Escribe el informe en docs/simulacion_2027.md.
// Se hacen dos escenarios: A) oferta actual; B) hipotético con los centros "por definir" activos.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { OFERTA_INICIAL } from './ofertaInicial';
import { PREESCOLAR, claveSalon, esPreescolar, etiquetaGrado } from '../src/data/grados';
import { leerExcelEstudiantes } from '../src/lib/excel';
import { asignar, crearGenerador, type ResultadoAsignacion } from '../src/lib/asignacion';
import { errorCentroSalon, salonesPreescolar } from '../src/lib/preescolar';
import { fechaHoraTitulo } from '../src/lib/textos';
import { prepararEntrada, type Datos } from '../src/pages/asignacion/comun';
import type { CodigoGrado, Estudiante, Jornada, Preferencias } from '../src/types';

// ─── Parámetros (se pueden cambiar) ──────────────────────────────────────────

/** Proyección 2027 de la carta: salones por grado. */
const SALONES_POR_GRADO: [CodigoGrado, number][] = [
  ['PREJARDIN', 1], ['JARDIN', 1], ['TRANSICION', 1],
  ['1', 3], ['2', 3], ['3', 2], ['4', 2], ['5', 2],
  ['6', 3], ['7', 3], ['8', 2], ['9', 2], ['10', 2], ['11', 2],
];
const PREFIJO: Partial<Record<CodigoGrado, string>> = { PREJARDIN: 'PJ', JARDIN: 'J', TRANSICION: 'T' };
/** Grupos A y C en la mañana, B en la tarde. */
const jornadaDe = (indice: number): Jornada => (indice % 2 === 1 ? 'TARDE' : 'MAÑANA');

const SEMILLAS = [2027, 1105, 31415];
/** Semilla fija de las preferencias: el Excel y las preferencias no cambian entre ejecuciones. */
const SEMILLA_PREFERENCIAS = 20270101;
/** Peso de cada centro al elegir preferencias (1 si no aparece). */
const POPULARIDAD: Record<string, number> = { 'Robótica': 4, 'Microfútbol': 4, 'Asisbot': 2 };
const DOCENTE_HIPOTETICO = 'Docente simulado (hipotético)';

const PAQUETES: { nombre: string; grados: CodigoGrado[] }[] = [
  { nombre: 'Preescolar', grados: PREESCOLAR },
  { nombre: '1°', grados: ['1'] },
  { nombre: '2°–3°', grados: ['2', '3'] },
  { nombre: '4°–5°', grados: ['4', '5'] },
  { nombre: '6°–11°', grados: ['6', '7', '8', '9', '10', '11'] },
];

const RUTA_EXCEL = fileURLToPath(new URL('../ejemplos/simulacion_2027.xlsx', import.meta.url));
const RUTA_INFORME = fileURLToPath(new URL('../docs/simulacion_2027.md', import.meta.url));

function leerPorSalon(): number {
  const i = process.argv.indexOf('--por-salon');
  if (i === -1) return 32;
  const n = Number(process.argv[i + 1]);
  if (!Number.isInteger(n) || n < 1 || n > 60) {
    console.error('--por-salon debe ser un número entero entre 1 y 60.');
    process.exit(1);
  }
  return n;
}

// ─── 1. Excel ficticio ───────────────────────────────────────────────────────

async function generarExcel(porSalon: number): Promise<number> {
  const { default: ExcelJS } = await import('exceljs');
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Estudiantes');
  hoja.columns = [
    { header: 'APELLIDOS', width: 18 }, { header: 'NOMBRES', width: 14 },
    { header: 'CÓDIGO INSTITUCIONAL', width: 22 }, { header: 'GRADO', width: 12 },
    { header: 'GRUPO', width: 8 }, { header: 'JORNADA', width: 10 },
  ];
  hoja.getRow(1).font = { bold: true };
  let n = 0;
  for (const [grado, salones] of SALONES_POR_GRADO) {
    for (let s = 0; s < salones; s++) {
      const grupo = `${PREFIJO[grado] ?? grado}${String.fromCharCode(65 + s)}`;
      for (let i = 0; i < porSalon; i++) {
        const numero = String(++n).padStart(4, '0');
        hoja.addRow([`SIMULADO ${numero}`, 'ESTUDIANTE', `SIM-${numero}`, etiquetaGrado(grado), grupo, jornadaDe(s)]);
      }
    }
  }
  mkdirSync(dirname(RUTA_EXCEL), { recursive: true });
  await libro.xlsx.writeFile(RUTA_EXCEL);
  return n;
}

// ─── 2 y 3. Importación, preescolar y preferencias ───────────────────────────

/** Elige k ids sin repetir, con probabilidad proporcional al peso. */
function elegirPonderado(opciones: { id: number; peso: number }[], k: number, azar: () => number): number[] {
  const restantes = [...opciones];
  const elegidos: number[] = [];
  while (elegidos.length < k && restantes.length > 0) {
    let r = azar() * restantes.reduce((s, o) => s + o.peso, 0);
    let i = restantes.findIndex((o) => (r -= o.peso) < 0);
    if (i === -1) i = restantes.length - 1;
    elegidos.push(restantes.splice(i, 1)[0].id);
  }
  return elegidos;
}

interface Escenario {
  clave: 'A' | 'B';
  nombre: string;
  datos: Datos;
  avisos: string[];
}

/**
 * Mismas reglas que valida el trigger de la base de datos al guardar preferencias
 * (validate_student_preference): exactamente 3 distintas (o menos si hay menos), solo autorizadas.
 */
function errorPreferencias(preferencias: Preferencias, permitidas: ReadonlySet<number>): string | null {
  if (preferencias.length !== Math.min(3, permitidas.size)) return 'Debes elegir tres opciones.';
  if (new Set(preferencias).size !== preferencias.length) return 'No puedes repetir un Centro de Interés.';
  if (preferencias.some((id) => !permitidas.has(id))) return 'El Centro de Interés no está autorizado para tu grado.';
  return null;
}

function prepararEscenario(clave: 'A' | 'B', importados: Estudiante[]): Escenario {
  const avisos: string[] = [];

  // Oferta inicial 2027; en el escenario B, los centros "por definir" pasan a activos con un docente hipotético.
  const oferta = structuredClone(OFERTA_INICIAL).map((o) => (clave === 'B' && o.estado === 'por_definir'
    ? { ...o, estado: 'activo' as const, docente: DOCENTE_HIPOTETICO }
    : o));

  // Sin códigos repetidos (como la importación de la app).
  const vistos = new Set<string>();
  const estudiantes = importados.filter((e) => !vistos.has(e.codigo) && vistos.add(e.codigo));

  // Preescolar: cada salón a un centro de preescolar distinto (como harían sus docentes titulares).
  // Se revisa con la MISMA regla de la app (errorCentroSalon: activo, autorizado y con cupo).
  const centroPorSalon = new Map<string, number>();
  const centrosPreescolar = oferta.filter((o) => o.estado === 'activo' && o.grados.includes('PREJARDIN'));
  for (const [i, s] of salonesPreescolar(estudiantes, centroPorSalon).entries()) {
    const ofertaId = centrosPreescolar[i % centrosPreescolar.length].id;
    const error = errorCentroSalon(s, ofertaId, salonesPreescolar(estudiantes, centroPorSalon), oferta);
    if (error) avisos.push(`Preescolar ${s.grupo}: ${error}`);
    else centroPorSalon.set(claveSalon(s), ofertaId);
  }

  // Preferencias válidas, con algunos centros más populares.
  const azar = crearGenerador(SEMILLA_PREFERENCIAS);
  const preferencias: Record<string, Preferencias> = {};
  for (const e of estudiantes) {
    if (esPreescolar(e.grado)) continue;
    const permitidas = oferta.filter((o) => o.estado === 'activo' && o.grados.includes(e.grado));
    const prefs = elegirPonderado(permitidas.map((o) => ({ id: o.id, peso: POPULARIDAD[o.nombre] ?? 1 })), 3, azar);
    const error = errorPreferencias(prefs, new Set(permitidas.map((o) => o.id)));
    if (error) throw new Error(`${e.codigo}: ${error}`);
    preferencias[e.codigo] = prefs;
  }

  return {
    clave,
    nombre: clave === 'A' ? 'Escenario A — oferta actual' : 'Escenario B — hipotético: centros "por definir" activos',
    datos: {
      estudiantes, oferta, preferencias, salones: salonesPreescolar(estudiantes, centroPorSalon),
      propuesta: null, historial: [], eventos: [],
    },
    avisos,
  };
}

// ─── 5. Verificaciones (independientes del algoritmo) ────────────────────────

interface Verificacion { nombre: string; ok: boolean; detalle: string }

function verificar(d: Datos, r: ResultadoAsignacion): Verificacion[] {
  const estudiantePor = new Map(d.estudiantes.map((e) => [e.codigo, e]));
  const ofertaPor = new Map(d.oferta.map((o) => [o.id, o]));

  const ocupados = new Map<number, number>();
  for (const a of r.asignaciones) ocupados.set(a.ofertaId, (ocupados.get(a.ofertaId) ?? 0) + 1);
  const excedidos = d.oferta.filter((o) => (ocupados.get(o.id) ?? 0) > o.cupo);

  const apariciones = new Map<string, number>();
  for (const c of [...r.asignaciones.map((a) => a.codigo), ...r.pendientes.map((p) => p.codigo)]) {
    apariciones.set(c, (apariciones.get(c) ?? 0) + 1);
  }
  const repetidos = [...apariciones].filter(([, n]) => n > 1).map(([c]) => c);
  const faltantes = d.estudiantes.filter((e) => !apariciones.has(e.codigo)).map((e) => e.codigo);
  const desconocidos = [...apariciones.keys()].filter((c) => !estudiantePor.has(c));

  const malUbicados = r.asignaciones.filter((a) => {
    const o = ofertaPor.get(a.ofertaId);
    const e = estudiantePor.get(a.codigo);
    return !o || !e || o.estado !== 'activo' || !o.grados.includes(e.grado);
  }).map((a) => a.codigo);

  const lista = (xs: string[]) => xs.slice(0, 5).join(', ') + (xs.length > 5 ? '…' : '');
  return [
    {
      nombre: 'Ningún centro excede su cupo',
      ok: excedidos.length === 0,
      detalle: excedidos.length === 0 ? `${d.oferta.length} centros revisados`
        : `Excedidos: ${excedidos.map((o) => `${o.nombre} (${ocupados.get(o.id)}/${o.cupo})`).join(', ')}`,
    },
    {
      nombre: 'Cada estudiante aparece exactamente una vez',
      ok: repetidos.length === 0 && faltantes.length === 0 && desconocidos.length === 0,
      detalle: `${apariciones.size} de ${d.estudiantes.length} estudiantes`
        + (repetidos.length ? ` · repetidos: ${lista(repetidos)}` : '')
        + (faltantes.length ? ` · faltan: ${lista(faltantes)}` : '')
        + (desconocidos.length ? ` · desconocidos: ${lista(desconocidos)}` : ''),
    },
    {
      nombre: 'Nadie quedó en un centro inactivo o no autorizado para su grado',
      ok: malUbicados.length === 0,
      detalle: malUbicados.length === 0 ? `${r.asignaciones.length} asignaciones revisadas` : `Mal ubicados: ${lista(malUbicados)}`,
    },
  ];
}

// ─── 4. Ejecución y resumen por paquete ──────────────────────────────────────

interface FilaPaquete {
  paquete: string;
  estudiantes: number;
  centros: number;
  cupos: number;
  primera: number;
  segunda: number;
  tercera: number;
  preescolar: number;
  pendientes: number;
  /** Pendientes de un grado que todavía tiene centros con cupo libre (se resuelven con ajustes). */
  pendientesConCupoLibre: number;
  llenos: string[];
}

interface Corrida {
  semilla: number;
  ms: number;
  resultado: ResultadoAsignacion;
  paquetes: FilaPaquete[];
  verificaciones: Verificacion[];
}

function resumir(d: Datos, r: ResultadoAsignacion): FilaPaquete[] {
  const grado = new Map(d.estudiantes.map((e) => [e.codigo, e.grado]));
  const libres = new Map(r.ocupacion.map((o) => [o.ofertaId, o.libres]));
  const activos = d.oferta.filter((o) => o.estado === 'activo');
  const gradoConCupo = (g: CodigoGrado) => activos.some((o) => o.grados.includes(g) && libres.get(o.id)! > 0);

  return PAQUETES.map((p) => {
    const en = (codigo: string) => p.grados.includes(grado.get(codigo)!);
    const centros = activos.filter((o) => o.grados.some((g) => p.grados.includes(g)));
    const asignados = r.asignaciones.filter((a) => en(a.codigo));
    const pendientes = r.pendientes.filter((x) => en(x.codigo));
    return {
      paquete: p.nombre,
      estudiantes: d.estudiantes.filter((e) => p.grados.includes(e.grado)).length,
      centros: centros.length,
      cupos: centros.reduce((s, o) => s + o.cupo, 0),
      primera: asignados.filter((a) => a.ronda === 1).length,
      segunda: asignados.filter((a) => a.ronda === 2).length,
      tercera: asignados.filter((a) => a.ronda === 3).length,
      preescolar: asignados.filter((a) => a.ronda === 'fijada').length,
      pendientes: pendientes.length,
      pendientesConCupoLibre: pendientes.filter((x) => gradoConCupo(grado.get(x.codigo)!)).length,
      llenos: centros.filter((o) => libres.get(o.id) === 0).map((o) => o.nombre),
    };
  });
}

function correr(d: Datos, semilla: number): Corrida {
  const entrada = prepararEntrada(d, true, semilla); // reparto proporcional por salón
  const inicio = performance.now();
  const resultado = asignar(entrada);
  const ms = performance.now() - inicio;
  return { semilla, ms, resultado, paquetes: resumir(d, resultado), verificaciones: verificar(d, resultado) };
}

// ─── 6. Informe ──────────────────────────────────────────────────────────────

const tabla = (encabezados: string[], filas: (string | number)[][]) =>
  [`| ${encabezados.join(' | ')} |`, `|${encabezados.map(() => '---').join('|')}|`,
    ...filas.map((f) => `| ${f.join(' | ')} |`)].join('\n');

const pct = (n: number, total: number) => (total === 0 ? '—' : `${Math.round((100 * n) / total)} %`);
const rango = (xs: number[]) => (Math.min(...xs) === Math.max(...xs) ? `${xs[0]}` : `${Math.min(...xs)}–${Math.max(...xs)}`);
const variacion = (xs: number[]) => Math.max(...xs) - Math.min(...xs);
const centrosTexto = (n: number) => `${n} ${n === 1 ? 'centro' : 'centros'}`;

/** Cuántos estudiantes quedan en un centro distinto (o pasan a/de pendiente) entre dos corridas. */
function distintos(a: ResultadoAsignacion, b: ResultadoAsignacion): number {
  const centro = (r: ResultadoAsignacion) => new Map(r.asignaciones.map((x) => [x.codigo, x.ofertaId]));
  const ca = centro(a);
  const cb = centro(b);
  const codigos = new Set([...ca.keys(), ...cb.keys(), ...a.pendientes.map((p) => p.codigo)]);
  return [...codigos].filter((c) => (ca.get(c) ?? null) !== (cb.get(c) ?? null)).length;
}

function seccionEscenario(e: Escenario, corridas: Corrida[]): string {
  const [principal] = corridas;
  const totales = (c: Corrida) => c.paquetes.reduce((t, p) => ({
    primera: t.primera + p.primera, segunda: t.segunda + p.segunda, tercera: t.tercera + p.tercera,
    preescolar: t.preescolar + p.preescolar, pendientes: t.pendientes + p.pendientes,
  }), { primera: 0, segunda: 0, tercera: 0, preescolar: 0, pendientes: 0 });

  const partes = [`## ${e.nombre}`];
  if (e.clave === 'B') {
    partes.push(`> Solo dentro de la simulación: los centros "por definir" se activan con "${DOCENTE_HIPOTETICO}". La oferta de la app no cambia.`);
  }
  if (e.avisos.length) partes.push(`**Avisos:**\n${e.avisos.map((a) => `- ${a}`).join('\n')}`);

  partes.push('### Oferta frente a demanda', tabla(
    ['Paquete', 'Estudiantes', 'Centros activos', 'Cupos', 'Diferencia'],
    principal.paquetes.map((p) => [p.paquete, p.estudiantes, p.centros, p.cupos,
      p.cupos >= p.estudiantes ? `✅ sobran ${p.cupos - p.estudiantes}` : `❌ faltan ${p.estudiantes - p.cupos}`]),
  ));

  partes.push(`### Resultado con la semilla ${principal.semilla}`, tabla(
    ['Paquete', 'Estudiantes', 'Cupos', '1.ª opción', '2.ª opción', '3.ª opción', 'Preescolar', 'Pendientes', 'Centros llenos'],
    principal.paquetes.map((p) => [
      p.paquete, p.estudiantes, p.cupos,
      `${p.primera} (${pct(p.primera, p.estudiantes)})`, p.segunda, p.tercera, p.preescolar,
      `${p.pendientes}${p.pendientesConCupoLibre ? ` (${p.pendientesConCupoLibre} con cupo libre en su grado)` : ''}`,
      p.llenos.length ? p.llenos.join(', ') : '—',
    ]),
  ));
  const t = totales(principal);
  const total = e.datos.estudiantes.length;
  partes.push(`**Total:** ${total} estudiantes · 1.ª opción ${t.primera} (${pct(t.primera, total)}) · 2.ª ${t.segunda} · `
    + `3.ª ${t.tercera} · preescolar ${t.preescolar} · **pendientes ${t.pendientes} (${pct(t.pendientes, total)})** · `
    + `sorteos realizados: ${principal.resultado.sorteos.length}.`);

  partes.push(`### Estabilidad con ${corridas.length} semillas (${corridas.map((c) => c.semilla).join(', ')})`, tabla(
    ['Paquete', ...corridas.map((c) => `1.ª / 2.ª / 3.ª / pend. (semilla ${c.semilla})`),
      'Variación 1.ª (máx − mín)', 'Variación pendientes (máx − mín)'],
    PAQUETES.map((_, i) => {
      const ps = corridas.map((c) => c.paquetes[i]);
      return [ps[0].paquete, ...ps.map((p) => `${p.primera} / ${p.segunda} / ${p.tercera} / ${p.pendientes}`),
        variacion(ps.map((p) => p.primera)), variacion(ps.map((p) => p.pendientes))];
    }),
  ));
  const pendTot = corridas.map((c) => totales(c).pendientes);
  const primTot = corridas.map((c) => totales(c).primera);
  partes.push(`**Totales entre semillas:** 1.ª opción ${rango(primTot)} (variación ${variacion(primTot)}) · `
    + `pendientes ${rango(pendTot)} (variación ${variacion(pendTot)}).`);
  partes.push('**¿Cambia el sorteo a quién le toca?** En la ronda 1 entran siempre `mínimo(cupo, solicitudes)` por centro, '
    + 'así que *cuántos* obtienen su 1.ª opción no depende de la semilla; la semilla decide *quiénes*. '
    + 'Estudiantes con un resultado distinto al de la semilla ' + principal.semilla + ': '
    + corridas.slice(1).map((c) => {
      const n = distintos(principal.resultado, c.resultado);
      return `semilla ${c.semilla} → ${n} (${pct(n, total)})`;
    }).join(' · ') + '.');

  partes.push('### Verificaciones automáticas', tabla(
    ['Verificación', ...corridas.map((c) => `Semilla ${c.semilla}`)],
    principal.verificaciones.map((v, i) => [v.nombre, ...corridas.map((c) => `${c.verificaciones[i].ok ? '✅' : '❌'} ${c.verificaciones[i].detalle}`)]),
  ));

  partes.push('### Tiempo del algoritmo', corridas.map((c) => `- Semilla ${c.semilla}: ${c.ms.toFixed(1)} ms`).join('\n'));
  return partes.join('\n\n');
}

function puntosCoordinacion(escenarios: { e: Escenario; corridas: Corrida[] }[], cupoReferencia: number): string {
  const lineas: string[] = [];
  for (const { e, corridas } of escenarios) {
    const deficit = corridas[0].paquetes.filter((p) => p.estudiantes > p.cupos);
    lineas.push(`- **${e.nombre}:** ` + (deficit.length === 0
      ? 'la oferta alcanza para todos los paquetes.'
      : deficit.map((p) => `en ${p.paquete} faltan ${p.estudiantes - p.cupos} cupos `
        + `(≈ ${centrosTexto(Math.ceil((p.estudiantes - p.cupos) / cupoReferencia))} más de ${cupoReferencia} cupos)`).join('; ') + '.'));
    const conCupo = corridas[0].paquetes.filter((p) => p.pendientesConCupoLibre > 0);
    if (conCupo.length) {
      lineas.push(`  - Pendientes que **sí** tienen cupo libre en su grado (se resuelven con ajustes manuales): `
        + conCupo.map((p) => `${p.paquete}: ${p.pendientesConCupoLibre}`).join(', ') + '.');
    }
  }
  lineas.push('- Cuáles centros abrir o qué cupos ampliar lo decide el colegio; esta simulación solo muestra cuántos cupos faltan.');
  return `## Puntos para la coordinación\n\n${lineas.join('\n')}`;
}

// ─── Programa principal ──────────────────────────────────────────────────────

async function main() {
  const porSalon = leerPorSalon();
  const inicio = performance.now();

  const generados = await generarExcel(porSalon);
  const tExcel = performance.now();

  const archivo = new File([readFileSync(RUTA_EXCEL)], 'simulacion_2027.xlsx');
  const importacion = await leerExcelEstudiantes(archivo, new Set());
  const tImportacion = performance.now();
  if (importacion.conError.length > 0 || importacion.validos.length !== generados) {
    console.error(`La importación falló: ${importacion.validos.length} válidos de ${generados}, ${importacion.conError.length} con error.`);
    process.exit(1);
  }

  const escenarios: { e: Escenario; corridas: Corrida[] }[] = [];
  for (const clave of ['A', 'B'] as const) {
    const e = prepararEscenario(clave, importacion.validos);
    escenarios.push({ e, corridas: SEMILLAS.map((s) => correr(e.datos, s)) });
  }
  const tFin = performance.now();

  const salones = SALONES_POR_GRADO.reduce((s, [, n]) => s + n, 0);
  const informe = [
    '# Simulación 2027 — asignación a Centros de Interés',
    `> **Datos 100 % ficticios** (apellidos "SIMULADO", códigos SIM-0001…). Generado el ${fechaHoraTitulo(new Date())} con \`npm run simulacion${porSalon !== 32 ? ` -- --por-salon ${porSalon}` : ''}\`.`,
    '## Parámetros',
    [
      `- Proyección de la carta: ${salones} salones (${SALONES_POR_GRADO.map(([g, n]) => `${n} de ${etiquetaGrado(g)}`).join(', ')}).`,
      `- ${porSalon} estudiantes por salón → **${generados} estudiantes**. Grupos A y C en la mañana, B en la tarde.`,
      `- Archivo: \`ejemplos/simulacion_2027.xlsx\`, importado con la misma función de la app (${importacion.validos.length} filas válidas, ${importacion.conError.length} con error).`,
      `- Preferencias: 3 por estudiante, válidas para su grado, guardadas con la validación de la app. Semilla de preferencias ${SEMILLA_PREFERENCIAS}.`,
      `  Centros más populares: ${Object.entries(POPULARIDAD).map(([n, p]) => `${n} ×${p}`).join(', ')} (los demás ×1).`,
      '- Preescolar: cada salón asignado a un centro de preescolar distinto (no eligen).',
      `- Algoritmo con **reparto proporcional por salón**; semillas del sorteo: ${SEMILLAS.join(', ')}.`,
    ].join('\n'),
    ...escenarios.map(({ e, corridas }) => seccionEscenario(e, corridas)),
    puntosCoordinacion(escenarios, 35),
    '## Tiempos totales',
    [
      `- Generar el Excel: ${(tExcel - inicio).toFixed(0)} ms`,
      `- Importarlo y validarlo: ${(tImportacion - tExcel).toFixed(0)} ms`,
      `- Preparar los 2 escenarios y ejecutar ${escenarios.length * SEMILLAS.length} asignaciones: ${(tFin - tImportacion).toFixed(0)} ms`,
    ].join('\n'),
  ].join('\n\n') + '\n';

  mkdirSync(dirname(RUTA_INFORME), { recursive: true });
  writeFileSync(RUTA_INFORME, informe);
  console.log(informe);

  const fallas = escenarios.flatMap(({ e, corridas }) => corridas.flatMap((c) =>
    c.verificaciones.filter((v) => !v.ok).map((v) => `${e.clave} / semilla ${c.semilla}: ${v.nombre} — ${v.detalle}`)));
  if (fallas.length > 0) {
    console.error(`\n❌ FALLARON ${fallas.length} verificaciones:\n${fallas.join('\n')}`);
    process.exit(1);
  }
  console.log(`✅ Todas las verificaciones pasaron. Informe: docs/simulacion_2027.md · Excel: ejemplos/simulacion_2027.xlsx`);
}

await main();
