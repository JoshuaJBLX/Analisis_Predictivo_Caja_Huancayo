import JSZip from "jszip";
import { fechaLimaDe, hoyLima, obtenerParametros, sumarDias } from "@/lib/config";
import { coincidenciaPorSolicitud } from "@/lib/kpis-panel";
import type { Database } from "@/lib/types";

type Fila = Record<string, string | number | boolean | null>;

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

function filaFecha(cursor: string, orden: number): Fila {
  const d = new Date(`${cursor}T00:00:00Z`);
  return {
    fecha: cursor, anio: d.getUTCFullYear(), mes: d.getUTCMonth() + 1,
    nombre_mes: MESES[d.getUTCMonth()], trimestre: Math.floor(d.getUTCMonth() / 3) + 1,
    semana_iso: semanaIso(cursor), anio_iso: d.getUTCFullYear(),
    dia_semana: d.getUTCDay(),
    es_fin_de_mes: d.getUTCDate() === new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate() ? 1 : 0,
    orden,
  };
}

/** Número de semana ISO-8601 (lunes como primer día, semana 1 con el primer jueves). */
function semanaIso(fecha: string): number {
  const d = new Date(`${fecha}T00:00:00Z`);
  const jueves = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  jueves.setUTCDate(jueves.getUTCDate() + 4 - (jueves.getUTCDay() || 7));
  const inicioAnio = new Date(Date.UTC(jueves.getUTCFullYear(), 0, 1));
  return Math.ceil(((jueves.getTime() - inicioAnio.getTime()) / 86_400_000 + 1) / 7);
}

function csv(filas: Fila[]): string {
  if (filas.length === 0) return "";
  const columnas = Object.keys(filas[0]);
  const escapar = (v: string | number | boolean | null) => {
    if (v === null) return "";
    // Solo las cadenas pueden ser interpretadas como fórmula por Excel.
    let s = typeof v === "string" ? v : String(v);
    if (typeof v === "string" && /^[\s]*[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const cuerpo = [columnas.join(","), ...filas.map((f) => columnas.map((c) => escapar(f[c] ?? null)).join(","))].join("\r\n");
  return `\uFEFF${cuerpo}\r\n`;
}

function validarLlaves(nombre: string, filas: Fila[], clave: string): void {
  const vistos = new Set<string>();
  for (const fila of filas) {
    const valor = String(fila[clave]);
    if (!valor) throw new Error(`${nombre}: clave ${clave} vacía`);
    if (vistos.has(valor)) throw new Error(`${nombre}: clave ${clave} duplicada (${valor})`);
    vistos.add(valor);
  }
}

export interface ResultadoExportacion {
  nombre: string;
  archivos: string[];
  filas: Record<string, number>;
  buffer: Buffer;
}

export async function exportarEstrella(db: Database): Promise<ResultadoExportacion> {
  const fechaHoy = hoyLima();
  const parametros = obtenerParametros();
  const dimFecha: Fila[] = [];
  let cursor = parametros.fecha_inicio;
  let n = 0;
  while (cursor <= fechaHoy && n < 5000) {
    dimFecha.push(filaFecha(cursor, ++n));
    cursor = sumarDias(cursor, 1);
  }
  const dimCliente: Fila[] = db.clientes.map((c, i) => ({
    cliente_id: c.id, codigo: c.codigo, region: c.region,
    origen: c.origen, fecha_registro: c.fecha_registro, segmento: c.segmento,
    edad: c.edad, anios_residencia: c.anios_residencia, vivienda: c.vivienda,
    orden: i + 1,
  }));
  const dimProducto: Fila[] = db.productos.map((p, i) => ({
    producto_id: p.id, codigo: p.codigo, nombre: p.nombre, tipo_sbs: p.tipo_sbs,
    tea_min: p.tea_min, tea_max: p.tea_max, origen: p.origen, orden: i + 1,
  }));
  const dimFrecuencia: Fila[] = parametros.frecuencias.map((f, i) => ({
    frecuencia: f.codigo, dias_entre_cuotas: f.dias_entre_cuotas, orden: i + 1,
  }));
  const dimBanda: Fila[] = [
    { banda: "Bajo", orden: 1, regla: "prob ≤ 0,15", accion: "Aprobación ágil" },
    { banda: "Medio", orden: 2, regla: "0,15 < prob ≤ 0,50", accion: "Evaluación reforzada" },
    { banda: "Alto", orden: 3, regla: "prob > 0,50", accion: "Garantía o rechazo" },
  ];
  const dimSegmento: Fila[] = [
    { segmento: "S1 · Créditos grandes y largos", orden: 1, descripcion: "Plazos largos y montos altos", estrategia: "Limitar plazo, pedir garante" },
    { segmento: "S2 · Jóvenes con créditos pequeños", orden: 2, descripcion: "Jóvenes, créditos pequeños", estrategia: "Créditos escalonados" },
    { segmento: "S3 · Adultos con créditos pequeños", orden: 3, descripcion: "Adultos, créditos pequeños", estrategia: "Fidelizar y preaprobar" },
  ];
  const dimEstadoCuota: Fila[] = ["pendiente", "pagada", "pagada_tarde", "vencida", "parcial"].map((e, i) => ({
    estado_cuota: e, orden: i + 1,
  }));
  const dimRegion: Fila[] = Array.from(new Set(db.clientes.map((c) => c.region))).map((r, i) => ({
    region: r, orden: i + 1, origen: "supuesto",
  }));

  // Auditoría A8: búsquedas con mapas (antes cada cuota y cada movimiento recorría toda la tabla).
  const clienteDePrestamo = new Map(db.prestamos.map((p) => [p.id, p.cliente_id]));
  const clienteDeBilletera = new Map(db.billeteras.map((b) => [b.id, b.cliente_id]));
  const factCuotas: Fila[] = db.cuotas.map((c) => ({
    cuota_id: c.id, prestamo_id: c.prestamo_id, cliente_id: clienteDePrestamo.get(c.prestamo_id) ?? "",
    fecha: c.fecha_vencimiento, numero_cuota: c.numero, capital: c.capital, interes: c.interes,
    monto: c.monto, monto_pagado: c.monto_pagado, estado_cuota: c.estado,
    dias_atraso: c.dias_atraso, tuvo_recordatorio: c.recordatorio_enviado_en ? 1 : 0,
    // Auditoría A8: sin la fecha de pago no se podía calcular «Pago tras recordatorio» (plan 4.3).
    // Es un atributo (sin relación activa con dim_fecha): vacío si la cuota no se pagó.
    fecha_pago: c.fecha_pago ?? null,
  }));
  const factPrestamos: Fila[] = db.prestamos.map((p) => ({
    prestamo_id: p.id, cliente_id: p.cliente_id, producto_id: p.producto_id,
    solicitud_id: p.solicitud_id, fecha: p.fecha_desembolso, monto: p.monto, tea: p.tea,
    plazo_meses: p.plazo_meses, frecuencia: p.frecuencia, n_cuotas: p.n_cuotas,
    banda: p.banda, segmento: p.segmento, estado: p.estado,
  }));
  const factMovimientos: Fila[] = db.movimientos.map((m) => ({
    movimiento_id: m.id, cliente_id: clienteDeBilletera.get(m.billetera_id) ?? "",
    fecha: m.fecha, tipo: m.tipo, monto: m.monto, medio: m.medio, saldo_resultante: m.saldo_resultante,
  }));
  const coincidencias = coincidenciaPorSolicitud(db);
  const factSolicitudes: Fila[] = db.solicitudes.map((s) => {
    // Tri-estado: 1 coincide, 0 difiere, -1 sin opinión válida (no cuenta en el KPI).
    const opinion = coincidencias.get(s.id);
    return {
      solicitud_id: s.id, cliente_id: s.cliente_id, producto_id: s.producto_id,
      fecha: fechaLimaDe(s.created_at), monto: s.monto, plazo_meses: s.plazo_meses,
      frecuencia: s.frecuencia, prob_riesgo_bruta: s.prob_riesgo_bruta,
      prob_calibrada: s.prob_calibrada, banda: s.banda, segmento: s.segmento,
      estado: s.estado, coincide_llm: opinion === undefined ? -1 : opinion ? 1 : 0,
    };
  });
  const factKpi: Fila[] = db.kpi_diario.map((k) => ({
    id: k.id, fecha: k.fecha, mora_simulada: k.mora_simulada,
    saldo_vigente: k.saldo_vigente, saldo_atrasado: k.saldo_atrasado,
    cuotas_exigibles: k.cuotas_exigibles, cuotas_vencidas: k.cuotas_vencidas,
    cuotas_pagadas_tiempo: k.cuotas_pagadas_tiempo, cuotas_en_riesgo: k.cuotas_en_riesgo,
    recordatorios: k.recordatorios, pagos_tras_recordatorio: k.pagos_tras_recordatorio,
  }));

  // Los vencimientos pueden ser posteriores a hoy: extender dim_fecha para que
  // TODAS las fechas de los hechos tengan su fila dimensional.
  const fechaMaxima = [factCuotas, factPrestamos, factMovimientos, factSolicitudes, factKpi]
    .flat()
    .reduce((max, f) => (String(f.fecha ?? "") > max ? String(f.fecha) : max), fechaHoy);
  let cursorExtra = sumarDias(fechaHoy, 1);
  while (cursorExtra <= fechaMaxima && dimFecha.length < 10000) {
    dimFecha.push(filaFecha(cursorExtra, dimFecha.length + 1));
    cursorExtra = sumarDias(cursorExtra, 1);
  }

  validarLlaves("fact_cuotas", factCuotas, "cuota_id");
  validarLlaves("fact_prestamos", factPrestamos, "prestamo_id");
  validarLlaves("fact_movimientos", factMovimientos, "movimiento_id");
  validarLlaves("fact_solicitudes", factSolicitudes, "solicitud_id");
  validarLlaves("fact_kpi_diario", factKpi, "id");
  for (const [nombre, filas, clave] of [
    ["dim_cliente", dimCliente, "cliente_id"], ["dim_producto", dimProducto, "producto_id"],
    ["dim_fecha", dimFecha, "fecha"], ["dim_frecuencia", dimFrecuencia, "frecuencia"],
    ["dim_banda", dimBanda, "banda"], ["dim_segmento", dimSegmento, "segmento"],
    ["dim_estado_cuota", dimEstadoCuota, "estado_cuota"], ["dim_region", dimRegion, "region"],
  ] as [string, Fila[], string][]) validarLlaves(nombre, filas, clave);

  // Validación genérica de TODAS las llaves foráneas antes de escribir el ZIP.
  const conjuntos = new Map<string, Set<string>>([
    ["cliente_id", new Set(dimCliente.map((d) => String(d.cliente_id)))],
    ["producto_id", new Set(dimProducto.map((d) => String(d.producto_id)))],
    ["prestamo_id", new Set(factPrestamos.map((d) => String(d.prestamo_id)))],
    ["solicitud_id", new Set(factSolicitudes.map((d) => String(d.solicitud_id)))],
    ["fecha", new Set(dimFecha.map((d) => String(d.fecha)))],
    ["frecuencia", new Set(dimFrecuencia.map((d) => String(d.frecuencia)))],
    ["banda", new Set(dimBanda.map((d) => String(d.banda)))],
    ["segmento", new Set(dimSegmento.map((d) => String(d.segmento)))],
    ["estado_cuota", new Set(dimEstadoCuota.map((d) => String(d.estado_cuota)))],
  ]);
  const referencias: [string, string, string][] = [
    ["fact_cuotas", "prestamo_id", "prestamo_id"],
    ["fact_cuotas", "cliente_id", "cliente_id"],
    ["fact_cuotas", "fecha", "fecha"],
    ["fact_cuotas", "estado_cuota", "estado_cuota"],
    ["fact_prestamos", "cliente_id", "cliente_id"],
    ["fact_prestamos", "producto_id", "producto_id"],
    ["fact_prestamos", "solicitud_id", "solicitud_id"],
    ["fact_prestamos", "fecha", "fecha"],
    ["fact_prestamos", "frecuencia", "frecuencia"],
    ["fact_prestamos", "banda", "banda"],
    ["fact_prestamos", "segmento", "segmento"],
    ["fact_movimientos", "cliente_id", "cliente_id"],
    ["fact_movimientos", "fecha", "fecha"],
    ["fact_solicitudes", "cliente_id", "cliente_id"],
    ["fact_solicitudes", "producto_id", "producto_id"],
    ["fact_solicitudes", "fecha", "fecha"],
    ["fact_solicitudes", "frecuencia", "frecuencia"],
    ["fact_solicitudes", "banda", "banda"],
    ["fact_solicitudes", "segmento", "segmento"],
    ["fact_kpi_diario", "fecha", "fecha"],
  ];
  const tablas: Record<string, Fila[]> = {
    fact_cuotas: factCuotas, fact_prestamos: factPrestamos, fact_movimientos: factMovimientos,
    fact_solicitudes: factSolicitudes, fact_kpi_diario: factKpi,
  };
  for (const [tabla, campo, dim] of referencias) {
    const validos = conjuntos.get(dim);
    if (!validos) throw new Error(`Validación FK: dimensión ${dim} inexistente`);
    for (const fila of tablas[tabla]) {
      const valor = String(fila[campo] ?? "");
      if (!validos.has(valor)) throw new Error(`${tabla}.${campo}: llave foránea inexistente (${valor})`);
    }
  }

  const conteoFilas: Record<string, number> = {
    "fact_cuotas.csv": factCuotas.length,
    "fact_prestamos.csv": factPrestamos.length,
    "fact_movimientos.csv": factMovimientos.length,
    "fact_solicitudes.csv": factSolicitudes.length,
    "fact_kpi_diario.csv": factKpi.length,
    "dim_fecha.csv": dimFecha.length,
    "dim_cliente.csv": dimCliente.length,
    "dim_producto.csv": dimProducto.length,
    "dim_frecuencia.csv": dimFrecuencia.length,
    "dim_banda.csv": dimBanda.length,
    "dim_segmento.csv": dimSegmento.length,
    "dim_estado_cuota.csv": dimEstadoCuota.length,
    "dim_region.csv": dimRegion.length,
  };
  const archivos: Record<string, string> = {
    "fact_cuotas.csv": csv(factCuotas),
    "fact_prestamos.csv": csv(factPrestamos),
    "fact_movimientos.csv": csv(factMovimientos),
    "fact_solicitudes.csv": csv(factSolicitudes),
    "fact_kpi_diario.csv": csv(factKpi),
    "dim_fecha.csv": csv(dimFecha),
    "dim_cliente.csv": csv(dimCliente),
    "dim_producto.csv": csv(dimProducto),
    "dim_frecuencia.csv": csv(dimFrecuencia),
    "dim_banda.csv": csv(dimBanda),
    "dim_segmento.csv": csv(dimSegmento),
    "dim_estado_cuota.csv": csv(dimEstadoCuota),
    "dim_region.csv": csv(dimRegion),
    "LEEME.txt": `RiesgoScore Huancayo · exportación OLAP ${fechaHoy}\nUTF-8, separador coma, punto decimal.\n` +
      `Prototipo académico: clientes y transacciones SIMULADOS. No es un canal oficial de Caja Huancayo.\n` +
      `Hechos: fact_cuotas (grano cuota; fecha = vencimiento, fecha_pago = atributo vacío si no se pagó), fact_prestamos (préstamo; fecha = desembolso), fact_movimientos (movimiento de billetera), fact_solicitudes (solicitud; fecha = creación, hora de Lima), fact_kpi_diario (día).\n` +
      `Dimensiones: dim_fecha (continua ${parametros.fecha_inicio} a ${fechaHoy}), dim_cliente, dim_producto, dim_frecuencia, dim_banda, dim_segmento, dim_estado_cuota, dim_region.\n` +
      `Todas las relaciones son 1:* desde la dimensión al hecho. Ordenar columnas "orden" por columna.\n` +
      `La mora simulada usa una definición simplificada; ver docs/KPIS.md.\n` +
      `coincide_llm es tri-estado: 1 coincide, 0 difiere, -1 sin opinión válida (excluir del denominador del KPI).\n` +
      `dim_fecha incluye semana_iso y anio_iso (ISO-8601) y fechas futuras de vencimiento.\n`,
  };
  const zip = new JSZip();
  for (const [nombre, contenido] of Object.entries(archivos)) zip.file(nombre, contenido);
  const buffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  return {
    nombre: `powerbi_export_${fechaHoy.replace(/-/g, "")}.zip`,
    archivos: Object.keys(archivos),
    filas: conteoFilas,
    buffer,
  };
}
