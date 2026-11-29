import { sumarDias } from "@/lib/config";
import type { Cuota, Database, KpiDiario, Prestamo } from "@/lib/types";

export function saldoPendiente(prestamo: Prestamo, cuotas: Cuota[]): number {
  return cuotas
    .filter((c) => c.prestamo_id === prestamo.id && c.estado !== "pagada" && c.estado !== "pagada_tarde")
    .reduce((s, c) => s + c.capital, 0);
}

/** Mora simulada (definición simplificada S-19, documentada en docs/SUPUESTOS.md):
 *  saldo de cuotas vencidas / saldo total exigible; toda cuota impaga se marca vencida desde el día 1. */
export function calcularKpiDiario(db: Database, fecha: string): KpiDiario {
  const cuotasHasta = db.cuotas.filter((c) => c.fecha_vencimiento <= fecha);
  const prestamos = db.prestamos.filter((p) => p.fecha_desembolso <= fecha);
  const porPrestamo = new Map<string, Cuota[]>();
  for (const c of cuotasHasta) {
    const lista = porPrestamo.get(c.prestamo_id) ?? [];
    lista.push(c);
    porPrestamo.set(c.prestamo_id, lista);
  }
  let saldoTotal = 0;
  let saldoAtrasado = 0;
  for (const p of prestamos) {
    const saldo = saldoPendiente(p, cuotasHasta);
    saldoTotal += saldo;
    const cuotas = porPrestamo.get(p.id) ?? [];
    saldoAtrasado += cuotas
      .filter((c) => c.estado === "vencida")
      .reduce((s, c) => s + c.capital, 0);
  }
  const vencidas = cuotasHasta.filter((c) => c.estado === "vencida");
  const pagadasTiempo = cuotasHasta.filter(
    (c) => (c.estado === "pagada" || c.estado === "pagada_tarde") && c.fecha_pago && c.fecha_pago <= c.fecha_vencimiento,
  );
  const enRiesgo = cuotasHasta.filter((c) => c.estado === "vencida").length +
    db.cuotas.filter((c) => c.estado === "pendiente" && c.fecha_vencimiento > fecha &&
      c.fecha_vencimiento <= sumarDias(fecha, 7)).length;
  const recordatorios = db.recordatorios.filter((r) => r.fecha <= fecha).length;
  const pagosTrasRecordatorio = db.cuotas.filter((c) => {
    if (!c.recordatorio_enviado_en || !c.fecha_pago) return false;
    const limite = sumarDias(c.fecha_vencimiento, 3);
    return c.fecha_pago >= c.fecha_vencimiento && c.fecha_pago <= limite;
  }).length;
  return {
    id: `kpi-${fecha}`,
    fecha,
    mora_simulada: saldoTotal > 0 ? (saldoAtrasado / saldoTotal) * 100 : 0,
    saldo_vigente: Math.round(saldoTotal * 100) / 100,
    saldo_atrasado: Math.round(saldoAtrasado * 100) / 100,
    cuotas_exigibles: cuotasHasta.length,
    cuotas_vencidas: vencidas.length,
    cuotas_pagadas_tiempo: pagadasTiempo.length,
    cuotas_en_riesgo: enRiesgo,
    recordatorios,
    pagos_tras_recordatorio: pagosTrasRecordatorio,
    created_at: new Date().toISOString(),
  };
}

export function recalcularKpisHistorico(db: Database, desde: string, hasta: string): void {
  const mapa = new Map(db.kpi_diario.map((k) => [k.fecha, k]));
  const dias = Math.max(0, Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / 86400000));
  for (let i = 0; i <= dias; i++) {
    const fecha = sumarDias(desde, i);
    const kpi = calcularKpiDiario(db, fecha);
    const anterior = mapa.get(fecha);
    if (anterior) Object.assign(anterior, kpi);
    else db.kpi_diario.push(kpi);
  }
  db.kpi_diario.sort((a, b) => a.fecha.localeCompare(b.fecha));
}
