import { NextResponse } from "next/server";
import { z } from "zod";
import { autorizar, errorServidor } from "@/lib/api";
import { leerBase } from "@/lib/db/store";
import { estimarFilas, filasDeNegocio, generarCorrida } from "@/lib/generador/cartera";

const esquema = z.object({
  n_clientes: z.number().int().min(50).max(300),
  semilla: z.number().int().optional(),
  pi_objetivo: z.number().min(0.005).max(0.6).optional(),
});

export async function POST(request: Request) {
  try {
    const acceso = await autorizar(["admin"]);
    if ("respuesta" in acceso) return acceso.respuesta;
    const datos = esquema.parse(await request.json());
    const estimacion = estimarFilas(datos.n_clientes, filasDeNegocio(await leerBase()));
    if (estimacion.aviso) return NextResponse.json({ error: estimacion.aviso }, { status: 400 });
    const corrida = await generarCorrida({ ...datos, admin_id: acceso.sesion.user_id });
    return NextResponse.json({ ok: true, corrida, estimacion });
  } catch (error) {
    return errorServidor(error);
  }
}
