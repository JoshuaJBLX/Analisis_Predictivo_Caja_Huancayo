import { sumarDias } from "@/lib/config";
import type { Banda, Database } from "@/lib/types";

/** Alertas de cuotas para cobranza preventiva (plan maestro 5.5; auditoría A2, H-36).
 *
 *  Regla TRANSPARENTE de nivel de riesgo (supuesto S-24, docs/SUPUESTOS.md). Suma de puntos:
 *  · banda del préstamo al otorgarlo: Bajo 0 · Medio 2 · Alto 4;
 *  · atrasos previos del cliente (cuotas pagadas tarde o vencidas): 0 → 0 · 1–2 → 1 · 3 o más → 2;
 *    si además tiene alguna cuota vencida hoy: +2;
 *  · cobertura de la billetera (saldo / monto de la cuota): ≥ 2 → 0 · de 1 a 2 → 1 · < 1 → 3;
 *  · días para vencer: ≤ 2 días → +1.
 *  Nivel: ≥ 6 puntos Alto · 3 a 5 Medio · 0 a 2 Bajo.
 *  Acción sugerida: Alto → revisar reprogramación · Medio → llamar al cliente · Bajo → enviar recordatorio.
 *  NO usa destino_latente (la variable secreta de la simulación). */

export type NivelAlerta = "Alto" | "Medio" | "Bajo";

export interface Alerta {
  cuota_id: string;
  cliente_codigo: string;
  cliente_nombre: string;
  banda: Banda;
  numero: number;
  fecha_vencimiento: string;
  dias_para_vencer: number;
  monto: number;
  cobertura: number;
  atrasos_previos: number;
  tiene_vencida: boolean;
  puntos: number;
  nivel: NivelAlerta;
  accion: string;
  recordatorio_enviado: boolean;
}

const PUNTOS_BANDA: Record<Banda, number> = { Bajo: 0, Medio: 2, Alto: 4 };
const ACCION: Record<NivelAlerta, string> = {
  Alto: "Revisar reprogramación",
  Medio: "Llamar al cliente",
  Bajo: "Enviar recordatorio",
};

function diasEntre(desde: string, hasta: string): number {
  return Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / 86400000);
}

export function puntosAlerta(p: { banda: Banda; atrasos: number; tieneVencida: boolean; cobertura: number; dias: number }): number {
  return PUNTOS_BANDA[p.banda]
    + (p.atrasos >= 3 ? 2 : p.atrasos >= 1 ? 1 : 0)
    + (p.tieneVencida ? 2 : 0)
    + (p.cobertura >= 2 ? 0 : p.cobertura >= 1 ? 1 : 3)
    + (p.dias <= 2 ? 1 : 0);
}

export function nivelDe(puntos: number): NivelAlerta {
  return puntos >= 6 ? "Alto" : puntos >= 3 ? "Medio" : "Bajo";
}

/** Cuotas pendientes que vencen entre hoy y hoy + `dias`, ordenadas por riesgo (y luego por fecha). */
export function calcularAlertas(db: Database, hoy: string, dias = 7): Alerta[] {
  const tope = sumarDias(hoy, dias);
  const prestamos = new Map(db.prestamos.map((p) => [p.id, p]));
  const clientes = new Map(db.clientes.map((c) => [c.id, c]));
  const billeteras = new Map(db.billeteras.map((b) => [b.cliente_id, b]));
  const atrasos = new Map<string, number>();
  const conVencida = new Set<string>();
  for (const c of db.cuotas) {
    const p = prestamos.get(c.prestamo_id);
    if (!p) continue;
    if (c.estado === "pagada_tarde" || c.estado === "vencida") atrasos.set(p.cliente_id, (atrasos.get(p.cliente_id) ?? 0) + 1);
    if (c.estado === "vencida") conVencida.add(p.cliente_id);
  }
  const alertas: Alerta[] = [];
  for (const c of db.cuotas) {
    if (c.estado !== "pendiente" || c.fecha_vencimiento < hoy || c.fecha_vencimiento > tope) continue;
    const p = prestamos.get(c.prestamo_id);
    const cliente = p ? clientes.get(p.cliente_id) : undefined;
    if (!p || !cliente) continue;
    const saldo = billeteras.get(cliente.id)?.saldo ?? 0;
    const cobertura = c.monto > 0 ? saldo / c.monto : 0;
    const diasParaVencer = diasEntre(hoy, c.fecha_vencimiento);
    const atrasosPrevios = atrasos.get(cliente.id) ?? 0;
    const tieneVencida = conVencida.has(cliente.id);
    const puntos = puntosAlerta({ banda: p.banda, atrasos: atrasosPrevios, tieneVencida, cobertura, dias: diasParaVencer });
    const nivel = nivelDe(puntos);
    alertas.push({
      cuota_id: c.id, cliente_codigo: cliente.codigo, cliente_nombre: `${cliente.nombres} ${cliente.apellidos}`,
      banda: p.banda, numero: c.numero, fecha_vencimiento: c.fecha_vencimiento, dias_para_vencer: diasParaVencer,
      monto: c.monto, cobertura: Math.round(cobertura * 100) / 100, atrasos_previos: atrasosPrevios,
      tiene_vencida: tieneVencida, puntos, nivel, accion: ACCION[nivel],
      recordatorio_enviado: Boolean(c.recordatorio_enviado_en),
    });
  }
  return alertas.sort((a, b) => b.puntos - a.puntos || a.fecha_vencimiento.localeCompare(b.fecha_vencimiento));
}
