import JSZip from "jszip";
import { hoyLima, obtenerParametros, sumarDias } from "@/lib/config";
import type { Database } from "@/lib/types";

type Fila = Record<string, string | number | boolean | null>;

function csv(filas: Fila[]): string {
  if (filas.length === 0) return "";
  const columnas = Object.keys(filas[0]);
  const escapar = (v: string | number | boolean | null) => {
    const s = v === null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [columnas.join(","), ...filas.map((f) => columnas.map((c) => escapar(f[c] ?? null)).join(","))].join("\n") + "\n";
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
    const d = new Date(`${cursor}T00:00:00Z`);
    const nombres = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
    dimFecha.push({
      fecha: cursor, anio: d.getUTCFullYear(), mes: d.getUTCMonth() + 1,
      nombre_mes: nombres[d.getUTCMonth()], trimestre: Math.floor(d.getUTCMonth() / 3) + 1,
      semana_iso: Math.ceil((d.getUTCDate() + new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).getUTCDay()) / 7),
      dia_semana: d.getUTCDay(), es_fin_de_mes: d.getUTCDate() === new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate() ? 1 : 0,
      orden: ++n,
    });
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
    { banda: "Bajo", orden: 1, regla: "prob < 0,15", accion: "Aprobación ágil" },
    { banda: "Medio", orden: 2, regla: "0,15 ≤ prob < 0,50", accion: "Evaluación reforzada" },
    { banda: "Alto", orden: 3, regla: "prob ≥ 0,50", accion: "Garantía o rechazo" },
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

  const factCuotas: Fila[] = db.cuotas.map((c) => ({
    cuota_id: c.id, prestamo_id: c.prestamo_id, cliente_id: db.prestamos.find((p) => p.id === c.prestamo_id)?.cliente_id ?? "",
    fecha: c.fecha_vencimiento, numero_cuota: c.numero, capital: c.capital, interes: c.interes,
    monto: c.monto, monto_pagado: c.monto_pagado, estado_cuota: c.estado,
    dias_atraso: c.dias_atraso, tuvo_recordatorio: c.recordatorio_enviado_en ? 1 : 0,
  }));
  const factPrestamos: Fila[] = db.prestamos.map((p) => ({
    prestamo_id: p.id, cliente_id: p.cliente_id, producto_id: p.producto_id,
    solicitud_id: p.solicitud_id, fecha: p.fecha_desembolso, monto: p.monto, tea: p.tea,
    plazo_meses: p.plazo_meses, frecuencia: p.frecuencia, n_cuotas: p.n_cuotas,
    banda: p.banda, segmento: p.segmento, estado: p.estado,
  }));
  const factMovimientos: Fila[] = db.movimientos.map((m) => ({
    movimiento_id: m.id, cliente_id: db.billeteras.find((b) => b.id === m.billetera_id)?.cliente_id ?? "",
    fecha: m.fecha, tipo: m.tipo, monto: m.monto, medio: m.medio, saldo_resultante: m.saldo_resultante,
  }));
  const factSolicitudes: Fila[] = db.solicitudes.map((s) => ({
    solicitud_id: s.id, cliente_id: s.cliente_id, producto_id: s.producto_id,
    fecha: s.created_at.slice(0, 10), monto: s.monto, plazo_meses: s.plazo_meses,
    frecuencia: s.frecuencia, prob_riesgo_bruta: s.prob_riesgo_bruta,
    prob_calibrada: s.prob_calibrada, banda: s.banda, segmento: s.segmento,
    estado: s.estado, coincide_llm: db.opiniones_ia.some((o) => o.entidad_id === s.id && o.coincide_con_ml) ? 1 : 0,
  }));
  const factKpi: Fila[] = db.kpi_diario.map((k) => ({
    id: k.id, fecha: k.fecha, mora_simulada: k.mora_simulada,
    saldo_vigente: k.saldo_vigente, saldo_atrasado: k.saldo_atrasado,
    cuotas_exigibles: k.cuotas_exigibles, cuotas_vencidas: k.cuotas_vencidas,
    cuotas_pagadas_tiempo: k.cuotas_pagadas_tiempo, cuotas_en_riesgo: k.cuotas_en_riesgo,
    recordatorios: k.recordatorios, pagos_tras_recordatorio: k.pagos_tras_recordatorio,
  }));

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

  const clientes = new Set(dimCliente.map((d) => String(d.cliente_id)));
  const productos = new Set(dimProducto.map((d) => String(d.producto_id)));
  for (const f of factPrestamos) {
    if (!clientes.has(String(f.cliente_id)) || !productos.has(String(f.producto_id))) {
      throw new Error("fact_prestamos: llave foránea inexistente");
    }
  }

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
      `Hechos: fact_cuotas (grano cuota), fact_prestamos (préstamo), fact_movimientos (movimiento), fact_solicitudes (solicitud), fact_kpi_diario (día).\n` +
      `Dimensiones: dim_fecha (continua ${parametros.fecha_inicio} a ${fechaHoy}), dim_cliente, dim_producto, dim_frecuencia, dim_banda, dim_segmento, dim_estado_cuota, dim_region.\n` +
      `Todas las relaciones son 1:* desde la dimensión al hecho. Ordenar columnas "orden" por columna.\n` +
      `La mora simulada usa una definición simplificada; ver docs/KPIS.md.\n`,
  };
  const zip = new JSZip();
  for (const [nombre, contenido] of Object.entries(archivos)) zip.file(nombre, contenido);
  const buffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  return {
    nombre: `powerbi_export_${fechaHoy.replace(/-/g, "")}.zip`,
    archivos: Object.keys(archivos),
    filas: Object.fromEntries(Object.entries(archivos)
      .filter(([k]) => k.endsWith(".csv"))
      .map(([k, v]) => [k, v.split("\n").filter((linea) => linea.length > 0).length - 1])),
    buffer,
  };
}
