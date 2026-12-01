import { contextoReal, hoyLima, obtenerParametros, sumarDias } from "@/lib/config";
import { artefactoMetricas } from "@/lib/ml/artifacts";
import type { Database } from "@/lib/types";

/** Los 9 KPIs del plan maestro, sección 4.3, con fórmula, línea base, meta y origen
 *  (auditoría A2, H-35). Solo servidor. */
export type OrigenKpi = "real" | "oficial" | "simulado" | "supuesto";

export interface FilaKpi {
  nombre: string;
  valor: number | null;
  unidad: "%" | "puntos";
  formula: string;
  base: string;
  meta: string;
  origenValor: OrigenKpi;
  origenMeta: OrigenKpi;
  /** true = cumple la meta, false = no cumple, null = solo monitoreo o sin datos. */
  cumple: boolean | null;
}

const META_MORA = 4.0;

function pct(n: number, d: number): number | null {
  return d > 0 ? (n / d) * 100 : null;
}

function valorReal(clave: string): number | null {
  const v = contextoReal(clave) as { valor?: unknown } | undefined;
  const n = Number(v?.valor);
  return Number.isFinite(n) ? n : null;
}

/** Auditoría A8: coincidencia ML vs IA por SOLICITUD (la opinión válida más reciente de cada una).
 *  Es la misma definición en el panel del analista, el del admin y la exportación a Power BI.
 *  Devuelve solicitud → true (coincide) / false (difiere); las solicitudes sin opinión no están. */
export function coincidenciaPorSolicitud(db: Database): Map<string, boolean> {
  const ultima = new Map<string, { created_at: string; coincide: boolean }>();
  for (const o of db.opiniones_ia) {
    if (o.entidad_tipo !== "solicitud" || o.error || o.coincide_con_ml === null || o.coincide_con_ml === undefined) continue;
    const previa = ultima.get(o.entidad_id);
    if (!previa || o.created_at > previa.created_at) ultima.set(o.entidad_id, { created_at: o.created_at, coincide: o.coincide_con_ml });
  }
  return new Map([...ultima].map(([id, v]) => [id, v.coincide]));
}

export function calcularKpisPanel(db: Database): FilaKpi[] {
  const hoy = hoyLima();
  const meta = Number(obtenerParametros().meta_mora ?? META_MORA);
  const ultimo = db.kpi_diario.at(-1);
  // Línea base de la mora simulada: cierre de 2025 (comparable con la mora real dic-2025 = 3,79 %).
  const cierre2025 = [...db.kpi_diario].reverse().find((k) => k.fecha <= "2025-12-31" && k.saldo_vigente > 0);

  // UCI (oficial): matriz con umbral 0,15 y comparación con umbral 0,50 y "aprobar a todos".
  const oficiales = artefactoMetricas().oficiales as {
    matriz_confusion: { VN: number; FP: number; FN: number; VP: number };
    metricas_umbral_0_5?: { recall?: number; costo?: number };
    costo_aprobar_a_todos?: number;
    bandas?: Record<string, { creditos: number }>;
  };
  const m = oficiales.matriz_confusion;
  const recall = pct(m.VP, m.VP + m.FN);
  const costo = m.FN * 5 + m.FP;
  const recallBase = oficiales.metricas_umbral_0_5?.recall;
  const bajoUci = oficiales.bandas ? pct(oficiales.bandas.Bajo?.creditos ?? 0,
    Object.values(oficiales.bandas).reduce((s, b) => s + b.creditos, 0)) : null;

  // Cartera simulada (hoy).
  const enSiete = sumarDias(hoy, 7);
  const enRiesgo = db.cuotas.filter((c) => c.estado === "pendiente" && c.fecha_vencimiento >= hoy && c.fecha_vencimiento <= enSiete);
  const conRecordatorio = db.cuotas.filter((c) => c.recordatorio_enviado_en);
  const pagoTras = conRecordatorio.filter((c) => c.fecha_pago && c.fecha_pago >= c.fecha_vencimiento &&
    c.fecha_pago <= sumarDias(c.fecha_vencimiento, 3));
  const pagosTiempo = ultimo ? pct(ultimo.cuotas_pagadas_tiempo, ultimo.cuotas_exigibles) : null;
  const coincidencias = [...coincidenciaPorSolicitud(db).values()];
  const aprobacionAgil = pct(db.solicitudes.filter((s) => s.banda === "Bajo").length, db.solicitudes.length);
  const atendidas = pct(enRiesgo.filter((c) => c.recordatorio_enviado_en).length, enRiesgo.length);
  const moraReal = valorReal("mora_jun2026_pct");

  return [
    {
      nombre: "Ratio de mora (real)", valor: moraReal, unidad: "%",
      formula: "Cartera atrasada / colocaciones", base: "4,44 % (jun-2026, PCR)",
      meta: `≤ ${META_MORA.toFixed(1).replace(".", ",")} % (propuesta del grupo)`,
      origenValor: "real", origenMeta: "supuesto", cumple: moraReal === null ? null : moraReal <= meta,
    },
    {
      nombre: "Ratio de mora simulado", valor: ultimo?.mora_simulada ?? null, unidad: "%",
      formula: "Saldo de préstamos con alguna cuota > 30 días de atraso / saldo total vigente (sin castigados > 120 días)",
      base: cierre2025 ? `${cierre2025.mora_simulada.toFixed(2).replace(".", ",")} % (cierre 2025, simulado)` : "Primer cálculo del sistema",
      meta: `≤ ${META_MORA.toFixed(1).replace(".", ",")} % (propuesta del grupo)`,
      origenValor: "simulado", origenMeta: "supuesto", cumple: ultimo ? ultimo.mora_simulada <= meta : null,
    },
    {
      nombre: "Malos pagadores detectados (recall)", valor: recall, unidad: "%",
      formula: "VP / (VP + FN) con umbral 0,15 (UCI, conjunto de prueba)",
      base: recallBase !== undefined ? `${(recallBase * 100).toFixed(1).replace(".", ",")} % (umbral 0,50)` : "48,9 % (umbral 0,50)",
      meta: "≥ 80 %", origenValor: "oficial", origenMeta: "oficial", cumple: recall === null ? null : recall >= 80 - 1e-9,
    },
    {
      nombre: "Costo de errores", valor: costo, unidad: "puntos",
      formula: "FN × 5 + FP × 1 (UCI, conjunto de prueba)",
      base: `${oficiales.costo_aprobar_a_todos ?? 450} (aprobar a todos)`,
      meta: "≤ 193", origenValor: "oficial", origenMeta: "oficial", cumple: costo <= 193,
    },
    {
      nombre: "Aprobación ágil", valor: aprobacionAgil, unidad: "%",
      formula: "Solicitudes en banda Baja / total de solicitudes",
      base: bajoUci !== null ? `${bajoUci.toFixed(1).replace(".", ",")} % (UCI)` : "41,5 % (UCI)",
      meta: "≥ 40 %", origenValor: "simulado", origenMeta: "supuesto", cumple: aprobacionAgil === null ? null : aprobacionAgil >= 40,
    },
    {
      nombre: "Cuotas en riesgo atendidas", valor: atendidas, unidad: "%",
      formula: "Cuotas que vencen en ≤ 7 días con recordatorio / cuotas que vencen en ≤ 7 días",
      base: "Primer cálculo", meta: "≥ 90 % (propuesta del grupo)",
      origenValor: "simulado", origenMeta: "supuesto", cumple: atendidas === null ? null : atendidas >= 90,
    },
    {
      nombre: "Pago tras recordatorio", valor: pct(pagoTras.length, conRecordatorio.length), unidad: "%",
      formula: "Cuotas pagadas hasta 3 días después del vencimiento con recordatorio / cuotas con recordatorio",
      base: "Primer cálculo", meta: "Monitorear", origenValor: "simulado", origenMeta: "supuesto", cumple: null,
    },
    {
      nombre: "Pagos a tiempo", valor: pagosTiempo, unidad: "%",
      formula: "Cuotas pagadas hasta su vencimiento / cuotas exigibles",
      base: "Primer cálculo", meta: "Subir mes a mes", origenValor: "simulado", origenMeta: "supuesto", cumple: null,
    },
    {
      nombre: "Coincidencia ML vs IA generativa", valor: pct(coincidencias.filter(Boolean).length, coincidencias.length), unidad: "%",
      formula: "Solicitudes cuya opinión de IA más reciente coincide con la banda del ML / solicitudes con opinión válida",
      base: "—", meta: "Monitoreo", origenValor: "simulado", origenMeta: "supuesto", cumple: null,
    },
  ];
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** Mora simulada al cierre de cada mes desde ene-2025 (último día disponible de cada mes). */
export function moraMensual(db: Database): { etiqueta: string; mora: number }[] {
  const porMes = new Map<string, number>();
  for (const k of db.kpi_diario) porMes.set(k.fecha.slice(0, 7), k.mora_simulada);
  return [...porMes.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([mes, mora]) => ({
    etiqueta: `${MESES[Number(mes.slice(5, 7)) - 1]}-${mes.slice(2, 4)}`,
    mora: Math.round(mora * 100) / 100,
  }));
}
