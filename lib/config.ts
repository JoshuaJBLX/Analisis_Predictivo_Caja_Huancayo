import fs from "node:fs";
import path from "node:path";
import type { Parametros, Producto } from "@/lib/types";

/** Adaptador de config/parametros.json.
 *  El archivo versiona cada número como { valor, origen, fuente|justificacion }.
 *  Este módulo lo convierte a la forma plana que consumen el generador y la UI,
 *  sin perder la trazabilidad (contexto_real se conserva tal cual). */

type Crudo = Record<string, unknown>;

const CONFIG_PATH = path.join(process.cwd(), "config", "parametros.json");

function objeto(x: unknown): Crudo {
  return x && typeof x === "object" && !Array.isArray(x) ? (x as Crudo) : {};
}

function valorDe<T>(x: unknown, respaldo: T): T {
  const o = objeto(x);
  return ("valor" in o ? o.valor : respaldo) as T;
}

function numero(x: unknown, respaldo: number): number {
  const n = Number(valorDe(x, respaldo));
  return Number.isFinite(n) ? n : respaldo;
}

function texto(x: unknown, respaldo: string): string {
  const v = valorDe(x, respaldo);
  return v === undefined || v === null ? respaldo : String(v);
}

function arreglo<T>(x: unknown): T[] {
  return Array.isArray(x) ? (x as T[]) : [];
}

function origenDe(x: unknown, respaldo: "real" | "supuesto" = "supuesto"): "real" | "supuesto" {
  const o = objeto(x);
  return o.origen === "real" || o.origen === "supuesto" ? o.origen : respaldo;
}

/** Días entre cuotas: convención de modelado de la simulación (documentada en SUPUESTOS.md). */
const DIAS_POR_FRECUENCIA: Record<string, number> = {
  Mensual: 30, Quincenal: 15, Semanal: 7, Diaria: 1,
};

function respaldo(): Parametros {
  const ahora = "2026-11-29T00:00:00.000Z";
  const productos: Producto[] = [
    { id: "pequena_empresa", codigo: "PEQUENA_EMPRESA", nombre: "Pequeña empresa", tipo_sbs: "Pequeña empresa", frecuencias_permitidas: ["Mensual"], plazo_min_meses: 1, plazo_max_meses: 60, monto_min_soles: 1000, monto_max_soles: 200000, tea_min: 0.2682, tea_max: 1.1413, mezcla_pct: 64.55, origen: "supuesto", activo: true, created_at: ahora },
    { id: "microempresa", codigo: "MICROEMPRESA", nombre: "Microempresa", tipo_sbs: "Microempresa", frecuencias_permitidas: ["Mensual"], plazo_min_meses: 1, plazo_max_meses: 36, monto_min_soles: 500, monto_max_soles: 30000, tea_min: 0.4092, tea_max: 1.1413, mezcla_pct: 11.13, origen: "supuesto", activo: true, created_at: ahora },
    { id: "consumo", codigo: "CONSUMO", nombre: "Consumo", tipo_sbs: "Consumo", frecuencias_permitidas: ["Mensual"], plazo_min_meses: 1, plazo_max_meses: 60, monto_min_soles: 500, monto_max_soles: 90000, tea_min: 0.1335, tea_max: 1.1413, mezcla_pct: 19.97, origen: "supuesto", activo: true, created_at: ahora },
    { id: "hipotecario", codigo: "HIPOTECARIO", nombre: "Hipotecario", tipo_sbs: "Hipotecario", frecuencias_permitidas: ["Mensual"], plazo_min_meses: 12, plazo_max_meses: 240, monto_min_soles: 20000, monto_max_soles: 500000, tea_min: 0.099, tea_max: 0.1925, mezcla_pct: 4.35, origen: "supuesto", activo: true, created_at: ahora },
  ];
  return {
    contexto_real: {},
    meta_mora: 4,
    meta_mora_texto: "≤ 4,0 %",
    fecha_inicio: "2025-01-01",
    zona_horaria: "America/Lima",
    productos,
    frecuencias: ["Mensual", "Quincenal", "Semanal", "Diaria"].map((codigo) => ({
      codigo, dias_entre_cuotas: DIAS_POR_FRECUENCIA[codigo], plazo_min_meses: 1,
      plazo_max_meses: codigo === "Diaria" ? 3 : codigo === "Semanal" ? 12 : 120,
      origen: "supuesto" as const,
    })),
    calibration: { pi_origen: 0.30, pi_objetivo: 0.15, origen: "supuesto" },
    simulacion: {
      semilla: 40129, ingreso_base_soles: 1500, ingreso_min_soles: 1500, ingreso_max_soles: 12000,
      ratio_egreso_ingreso: 0.35, egreso_ratio_min: 0.35, egreso_ratio_max: 0.65,
      probabilidad_atraso_corto: 0.02,
      atraso_corto_por_frecuencia: { Mensual: 0.02, Quincenal: 0.01, Semanal: 0.005, Diaria: 0.002 },
      efecto_recordatorio: 0.15, ticket_promedio_real: 14124, recarga_media_soles: 250,
      recarga_min_soles: 50, recarga_max_soles: 5000,
      dias_castigo: 120, proporcion_clientes_activos: 0.75,
      reserva_prestamo_meses: 1, reserva_billetera_meses_ingreso: 0.5,
      region_por_defecto: "Junín", max_clientes_por_corrida: 300,
      definicion_mora_simulada: "ratio = saldo de préstamos con alguna cuota con más de 30 días de atraso / saldo total vigente",
    },
  };
}

let cache: Parametros | null = null;

export function obtenerParametros(): Parametros {
  if (cache) return cache;
  try {
    const raiz = objeto(JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8")));
    const bas = respaldo();
    const prod = objeto(raiz.productos);
    const freq = objeto(raiz.frecuencias);
    const cal = objeto(raiz.calibration);
    const sim = objeto(raiz.simulacion);
    const ctx = objeto(raiz.contexto_real);
    const mezcla = objeto(prod.mezcla_pct);
    const catalogo = arreglo<Crudo>(prod.catalogo);
    const porProducto = objeto(freq.por_producto);
    const cortos = objeto(freq.plazos_cortos_meses);

    const productos: Producto[] = catalogo
      .filter((c) => c.en_catalogo_generador !== false)
      .map((c) => {
        const id = String(c.id ?? "producto");
        const rangos = [objeto(c.tea_anual_pct), objeto(c.plazo_meses), objeto(c.monto_soles)];
        const origenes = rangos.flatMap((r) => [
          origenDe(objeto(r.min), "supuesto"), origenDe(objeto(r.max), "supuesto"),
        ]);
        let mezclaPct = numero(mezcla[id], 0);
        // S-01: medianas y grandes se reasignan a pequeña empresa para sumar 100 %.
        if (id === "pequena_empresa") {
          mezclaPct += numero(mezcla.medianas_empresas, 0) + numero(mezcla.grandes_empresas, 0);
        }
        return {
          id,
          codigo: id.toUpperCase().replace(/-/g, "_"),
          nombre: String(c.nombre ?? id),
          tipo_sbs: String(c.nombre ?? id),
          frecuencias_permitidas: arreglo<string>(valorDe(porProducto[id], ["Mensual"])),
          plazo_min_meses: numero(objeto(c.plazo_meses).min, 1),
          plazo_max_meses: numero(objeto(c.plazo_meses).max, 60),
          monto_min_soles: numero(objeto(c.monto_soles).min, 500),
          monto_max_soles: numero(objeto(c.monto_soles).max, 90000),
          tea_min: numero(objeto(c.tea_anual_pct).min, 20) / 100,
          tea_max: numero(objeto(c.tea_anual_pct).max, 100) / 100,
          mezcla_pct: mezclaPct,
          origen: origenes.includes("supuesto") ? "supuesto" : "real",
          fuente: String(objeto(objeto(c.tea_anual_pct).min).fuente ?? ""),
          activo: true,
          created_at: `${texto(raiz.fecha_consulta, "2026-11-29")}T00:00:00.000Z`,
        };
      });

    const permitidas = arreglo<string>(valorDe(freq.permitidas_global, ["Mensual"]));
    const atrasoPorFrecuencia: Record<string, number> = {};
    for (const [clave, valor] of Object.entries(objeto(sim.atraso_corto_prob_por_frecuencia))) {
      atrasoPorFrecuencia[clave] = numero(valor, 0.02);
    }

    cache = {
      contexto_real: ctx,
      meta_mora: numero(objeto(raiz.meta_mora).valor_pct, bas.meta_mora),
      meta_mora_texto: texto(objeto(raiz.meta_mora).texto, bas.meta_mora_texto ?? "≤ 4,0 %"),
      fecha_inicio: texto(raiz.fecha_inicio, bas.fecha_inicio),
      zona_horaria: texto(raiz.zona_horaria, bas.zona_horaria),
      productos: productos.length ? productos : bas.productos,
      frecuencias: permitidas.length ? permitidas.map((codigo) => ({
        codigo,
        dias_entre_cuotas: DIAS_POR_FRECUENCIA[codigo] ?? 30,
        plazo_min_meses: 1,
        plazo_max_meses: numero(cortos[codigo], 120),
        origen: origenDe(cortos[codigo], origenDe(freq.permitidas_global)),
        fuente: String(objeto(cortos[codigo]).fuente ?? objeto(freq.permitidas_global).fuente ?? ""),
      })) : bas.frecuencias,
      calibration: {
        pi_origen: numero(cal.pi_origen, 0.30),
        pi_objetivo: numero(cal.pi_objetivo, 0.15),
        origen: origenDe(cal.pi_objetivo),
        justificacion: String(objeto(cal.pi_objetivo).justificacion ?? ""),
      },
      simulacion: {
        semilla: numero(sim.semilla, 40129),
        ingreso_base_soles: numero(objeto(sim.ingresos_mensuales_soles).min, 1500),
        ingreso_min_soles: numero(objeto(sim.ingresos_mensuales_soles).min, 1500),
        ingreso_max_soles: numero(objeto(sim.ingresos_mensuales_soles).max, 12000),
        ratio_egreso_ingreso: numero(objeto(sim.egresos_ratio_ingresos).min, 0.35),
        egreso_ratio_min: numero(objeto(sim.egresos_ratio_ingresos).min, 0.35),
        egreso_ratio_max: numero(objeto(sim.egresos_ratio_ingresos).max, 0.65),
        probabilidad_atraso_corto: atrasoPorFrecuencia.Mensual ?? 0.02,
        atraso_corto_por_frecuencia: atrasoPorFrecuencia,
        efecto_recordatorio: numero(sim.recordatorio_reduce_prob_imago_pct, 15) / 100,
        ticket_promedio_real: numero(objeto(ctx.ticket_promedio_soles), 14124),
        recarga_media_soles: numero(sim.recarga_media_soles, 250),
        recarga_min_soles: numero(sim.recarga_min_soles, 50),
        recarga_max_soles: numero(sim.recarga_max_soles, 5000),
        dias_castigo: numero(sim.dias_castigo, 120),
        proporcion_clientes_activos: numero(sim.proporcion_clientes_activos, 0.75),
        reserva_prestamo_meses: numero(sim.reserva_prestamo_meses, 1),
        reserva_billetera_meses_ingreso: numero(sim.reserva_billetera_meses_ingreso, 0.5),
        region_por_defecto: texto(sim.region_por_defecto, "Junín"),
        max_clientes_por_corrida: 300,
        definicion_mora_simulada: texto(sim.definicion_mora_simulada, "Saldo de préstamos con atraso > 30 días / saldo total vigente"),
      },
    };
    return cache;
  } catch (error) {
    console.warn("[config] No se pudo leer config/parametros.json; se usan valores de respaldo.", error);
    cache = respaldo();
    return cache;
  }
}

/** Valor de un indicador del contexto real, con sus metadatos de origen. */
export function contextoReal(clave: string): unknown {
  return objeto(obtenerParametros().contexto_real)[clave];
}

export function productosActivos(): Producto[] {
  return obtenerParametros().productos.filter((p) => p.activo !== false);
}

/** Día civil (YYYY-MM-DD) en America/Lima de una marca de tiempo ISO. Evita el error de
 *  `iso.slice(0, 10)`, que da el día en UTC: después de las 7 p. m. en Lima ya es "mañana". */
export function fechaLimaDe(instante: string | Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: obtenerParametros().zona_horaria || "America/Lima",
    year: "numeric", month: "2-digit", day: "2-digit",
  }).format(typeof instante === "string" ? new Date(instante) : instante);
}

/** Fecha actual en America/Lima en formato YYYY-MM-DD (sin depender del servidor UTC). */
export function hoyLima(): string {
  return fechaLimaDe(new Date());
}

export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

export function mesDe(fecha: string): string {
  return fecha.slice(0, 7);
}
