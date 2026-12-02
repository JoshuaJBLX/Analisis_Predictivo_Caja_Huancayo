import { NextResponse } from "next/server";
import { autorizar, errorServidor } from "@/lib/api";
import { leerBase } from "@/lib/db/store";
import { estadoPuestaAlDia, ponerAlDia } from "@/lib/generador/ponerAlDia";

// Auditoría A10 (H-88): tope explícito = máximo del plan Hobby de Vercel con Fluid compute.
// El bloqueo de la base dura 280 s (lib/db/store.ts), así que siempre se libera antes.
export const maxDuration = 300;

/** Auditoría A9 (H-82): consulta liviana para el aviso «Poniendo la cartera al día…».
 *  Cualquier sesión puede leerla; solo devuelve fechas, sin datos de clientes. */
export async function GET() {
  try {
    const acceso = await autorizar();
    if ("respuesta" in acceso) return acceso.respuesta;
    return NextResponse.json(estadoPuestaAlDia(await leerBase()), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorServidor(error);
  }
}

export async function POST() {
  try {
    const acceso = await autorizar(["admin"]);
    if ("respuesta" in acceso) return acceso.respuesta;
    return NextResponse.json(await ponerAlDia());
  } catch (error) {
    return errorServidor(error);
  }
}
