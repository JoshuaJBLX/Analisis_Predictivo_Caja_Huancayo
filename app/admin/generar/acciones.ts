"use server";

import { requerirSesion } from "@/lib/auth";
import { leerBase } from "@/lib/db/store";
import { estimarFilas, filasDeNegocio } from "@/lib/generador/cartera";

/** Solo servidor: estima filas antes de generar, sin enviar el módulo del generador al cliente. */
export async function estimarFilasServidor(nClientes: number): Promise<{
  filas: number;
  mbAproximados: number;
  mbBaseDespues: number;
  detalle: Record<string, number>;
  aviso: string | null;
}> {
  // Auditoría A5: las acciones de servidor se pueden llamar sin pasar por la pantalla.
  await requerirSesion(["admin"]);
  if (!Number.isInteger(nClientes) || nClientes < 50 || nClientes > 300) {
    throw new Error("El número de clientes debe estar entre 50 y 300");
  }
  const estimacion = estimarFilas(nClientes, filasDeNegocio(await leerBase()));
  return {
    filas: estimacion.filas,
    mbAproximados: estimacion.mbAproximados,
    mbBaseDespues: estimacion.mbBaseDespues,
    detalle: estimacion.detalle,
    aviso: estimacion.aviso,
  };
}
