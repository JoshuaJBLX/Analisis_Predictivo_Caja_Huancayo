"use server";

import { calcularCuota } from "@/lib/ml/predict";

/** Acción de solo cálculo: expone la función del artefacto sin enviar el módulo a la UI. */
export async function estimarCuotaServidor(
  monto: number,
  tea: number,
  frecuencia: string,
  numeroCuotas: number,
): Promise<number> {
  const dias: Record<string, number> = { Mensual: 30, Quincenal: 15, Semanal: 7, Diaria: 1 };
  if (!Number.isFinite(monto) || monto <= 0 || monto > 10_000_000) throw new Error("Monto inválido");
  if (!Number.isFinite(tea) || tea < 0 || tea > 2) throw new Error("Tasa inválida");
  if (!(frecuencia in dias)) throw new Error("Frecuencia no válida");
  if (!Number.isInteger(numeroCuotas) || numeroCuotas < 1 || numeroCuotas > 1000) throw new Error("Número de cuotas inválido");
  return Math.round(calcularCuota(monto, tea, frecuencia, numeroCuotas) * 100) / 100;
}
