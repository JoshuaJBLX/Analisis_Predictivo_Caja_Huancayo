"use server";

import { estimarFilas } from "@/lib/generador/cartera";

/** Solo servidor: estima filas antes de generar, sin enviar el módulo del generador al cliente. */
export async function estimarFilasServidor(nClientes: number): Promise<{
  filas: number;
  mbAproximados: number;
  detalle: Record<string, number>;
  aviso: string | null;
}> {
  if (!Number.isInteger(nClientes) || nClientes < 50 || nClientes > 300) {
    throw new Error("El número de clientes debe estar entre 50 y 300");
  }
  const estimacion = estimarFilas(nClientes);
  return {
    filas: estimacion.filas,
    mbAproximados: estimacion.mbAproximados,
    detalle: estimacion.detalle,
    aviso: estimacion.aviso,
  };
}
