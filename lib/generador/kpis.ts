import { obtenerParametros, sumarDias } from "@/lib/config";
import type { Cuota, Database, EstadoPrestamo, KpiDiario, Prestamo } from "@/lib/types";

/** Versión de la definición de los KPI diarios. Si cambia, la puesta al día recalcula
 *  todo el histórico de kpi_diario (ver ponerAlDia). Historial:
 *  · (sin versión) hasta 2026-11-29: mora = cuotas vencidas / cuotas vencidas → solo 0 % o 100 % (H-21).
 *  · "plan-4.3-v2": definición del plan maestro, sección 4.3, calculada "a la fecha".
 *  · "plan-4.3-v3": + castigo (S-21): los préstamos con atraso > dias_castigo salen del ratio (H-28). */
export const VERSION_KPI = "plan-4.3-v3";

/** Atraso a partir del cual un préstamo cuenta como "en mora" (plan 4.3: "> 30 días"). */
export const DIAS_ATRASO_MORA = 30;

/** S-21: atraso a partir del cual el préstamo se castiga (por defecto 120 días). */
export function diasCastigo(): number {
  return obtenerParametros().simulacion.dias_castigo ?? 120;
}

function diasEntre(desde: string, hasta: string): number {
  return Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / 86400000);
}

/** ¿La cuota ya estaba pagada al cierre de `fecha`? Usa la fecha real de pago, así el
 *  histórico no "ve el futuro" (una cuota pagada en marzo seguía impaga en enero). */
export function pagadaAl(cuota: Cuota, fecha: string): boolean {
  if (cuota.estado !== "pagada" && cuota.estado !== "pagada_tarde") return false;
  return cuota.fecha_pago ? cuota.fecha_pago <= fecha : true;
}

/** Estado de un préstamo al cierre de `fecha`, a partir de sus cuotas:
 *  cancelado (todo pagado) · castigado (alguna cuota impaga con atraso > S-21) ·
 *  en_mora (alguna cuota impaga ya vencida) · vigente (al día). */
export function estadoPrestamo(cuotas: Cuota[], fecha: string): EstadoPrestamo {
  if (cuotas.length > 0 && cuotas.every((c) => pagadaAl(c, fecha))) return "cancelado";
  let maxAtraso = -1;
  for (const c of cuotas) {
    if (!pagadaAl(c, fecha) && c.fecha_vencimiento <= fecha) {
      maxAtraso = Math.max(maxAtraso, diasEntre(c.fecha_vencimiento, fecha));
    }
  }
  if (maxAtraso > diasCastigo()) return "castigado";
  return maxAtraso >= 0 ? "en_mora" : "vigente";
}

/** Capital pendiente de un préstamo al cierre de `fecha` (incluye cuotas futuras). */
export function saldoPendiente(prestamo: Prestamo, cuotas: Cuota[], fecha = "9999-12-31"): number {
  return cuotas
    .filter((c) => c.prestamo_id === prestamo.id && !pagadaAl(c, fecha))
    .reduce((s, c) => s + c.capital, 0);
}

/** KPI del día `fecha` (plan maestro, sección 4.3; supuesto S-19 en docs/SUPUESTOS.md).
 *
 *  Ratio de mora simulado = saldo de los préstamos con ALGUNA cuota con más de 30 días de
 *  atraso / saldo total vigente. "Saldo" = capital de las cuotas aún no pagadas, incluidas
 *  las que vencen después. Todo se evalúa con lo que se sabía al cierre de `fecha`.
 *  Los préstamos CASTIGADOS (alguna cuota con atraso > S-21, 120 días) salen del numerador
 *  y del denominador, como en la mora que publican las Cajas.
 *  Simplificación frente a la SBS: un solo umbral de 30 días para todos los tipos de
 *  crédito, sin cobranza judicial ni reprogramaciones (ver FUENTES.md §3). */
export function calcularKpiDiario(db: Database, fecha: string): KpiDiario {
  const prestamos = new Map(db.prestamos.filter((p) => p.fecha_desembolso <= fecha).map((p) => [p.id, p]));
  const saldoPorPrestamo = new Map<string, number>();
  const atrasoMaximo = new Map<string, number>();
  const castigo = diasCastigo();
  const enSieteDias = sumarDias(fecha, 7);
  let exigibles = 0;
  let vencidas = 0;
  let pagadasATiempo = 0;
  let proximas = 0;
  let pagosTrasRecordatorio = 0;

  for (const c of db.cuotas) {
    const prestamo = prestamos.get(c.prestamo_id);
    if (!prestamo) continue;
    const pagada = pagadaAl(c, fecha);
    if (!pagada) saldoPorPrestamo.set(prestamo.id, (saldoPorPrestamo.get(prestamo.id) ?? 0) + c.capital);

    if (c.fecha_vencimiento <= fecha) {
      exigibles++;
      if (pagada && c.fecha_pago && c.fecha_pago <= c.fecha_vencimiento) pagadasATiempo++;
      if (!pagada) {
        vencidas++;
        const atraso = diasEntre(c.fecha_vencimiento, fecha);
        atrasoMaximo.set(prestamo.id, Math.max(atrasoMaximo.get(prestamo.id) ?? 0, atraso));
      }
    } else if (!pagada && c.fecha_vencimiento <= enSieteDias) {
      proximas++;
    }

    if (pagada && c.recordatorio_enviado_en && c.fecha_pago &&
        c.fecha_pago >= c.fecha_vencimiento && c.fecha_pago <= sumarDias(c.fecha_vencimiento, 3)) {
      pagosTrasRecordatorio++;
    }
  }

  let saldoVigente = 0;
  let saldoAtrasado = 0;
  for (const [prestamoId, saldo] of saldoPorPrestamo) {
    const atraso = atrasoMaximo.get(prestamoId) ?? 0;
    if (atraso > castigo) continue; // castigado: fuera del ratio
    saldoVigente += saldo;
    if (atraso > DIAS_ATRASO_MORA) saldoAtrasado += saldo;
  }

  return {
    id: `kpi-${fecha}`,
    fecha,
    mora_simulada: saldoVigente > 0 ? (saldoAtrasado / saldoVigente) * 100 : 0,
    saldo_vigente: Math.round(saldoVigente * 100) / 100,
    saldo_atrasado: Math.round(saldoAtrasado * 100) / 100,
    cuotas_exigibles: exigibles,
    cuotas_vencidas: vencidas,
    cuotas_pagadas_tiempo: pagadasATiempo,
    cuotas_en_riesgo: vencidas + proximas,
    recordatorios: db.recordatorios.filter((r) => r.fecha <= fecha).length,
    pagos_tras_recordatorio: pagosTrasRecordatorio,
    created_at: new Date().toISOString(),
  };
}

export function recalcularKpisHistorico(db: Database, desde: string, hasta: string): void {
  const mapa = new Map(db.kpi_diario.map((k) => [k.fecha, k]));
  const dias = Math.max(0, diasEntre(desde, hasta));
  for (let i = 0; i <= dias; i++) {
    const fecha = sumarDias(desde, i);
    const kpi = calcularKpiDiario(db, fecha);
    const anterior = mapa.get(fecha);
    if (anterior) Object.assign(anterior, { ...kpi, created_at: anterior.created_at });
    else db.kpi_diario.push(kpi);
  }
  db.kpi_diario.sort((a, b) => a.fecha.localeCompare(b.fecha));
}
