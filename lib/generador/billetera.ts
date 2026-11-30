import { id } from "@/lib/db/store";
import { redondear } from "@/lib/generador/amortizacion";
import type { Movimiento } from "@/lib/types";

/** Descripciones de los movimientos automáticos de la billetera simulada. */
export const DESCRIPCION_INGRESO = "Ingreso mensual simulado";
export const DESCRIPCION_EGRESO = "Egreso mensual simulado";
export const DESCRIPCION_USO = "Uso del préstamo (capital de trabajo o compra)";
export const DESCRIPCION_REINVERSION = "Reinversión o ahorro del excedente";

/** S-26 (auditoría A4, H-39): si después del egreso del mes la billetera guarda más de la reserva
 *  (medio mes de ingreso por defecto), el excedente se reinvierte o se ahorra fuera de ella.
 *  Así la billetera no acumula ahorros de años y la cobertura saldo/cuota es realista. */
export function movimientoReinversion(billeteraId: string, fecha: string, saldo: number,
  ingresoMensual: number, reservaMesesIngreso: number): Movimiento | null {
  const excedente = redondear(saldo - ingresoMensual * reservaMesesIngreso);
  if (ingresoMensual <= 0 || excedente <= 0) return null;
  return {
    id: id(), billetera_id: billeteraId, fecha, tipo: "egreso", monto: excedente, medio: "automático",
    saldo_resultante: redondear(saldo - excedente), descripcion: DESCRIPCION_REINVERSION,
    created_at: new Date().toISOString(),
  };
}
