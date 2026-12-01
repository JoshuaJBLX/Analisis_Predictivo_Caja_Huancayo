import { NextResponse } from "next/server";
import { z } from "zod";
import { autorizar, errorServidor } from "@/lib/api";
import { leerBase } from "@/lib/db/store";
import { excedeLimite, respuestaLimite } from "@/lib/limites";
import { contextoLLM, guardarUsoLLM } from "@/lib/llm/cupo";
import { entradaOpinion } from "@/lib/llm/entrada";
import { segundaOpinion } from "@/lib/llm/servicio";

const esquema = z.object({ entidad_id: z.string().uuid(), entidad_tipo: z.enum(["cliente", "solicitud"]) });

export const maxDuration = 30;

export async function POST(request: Request) {
  try {
    const acceso = await autorizar(["analista", "admin"]);
    if ("respuesta" in acceso) return acceso.respuesta;
    // Auditoría A5: tope diario de consultas a la IA (por usuario y para toda la demo).
    // Auditoría A6: el contexto trae los proveedores con cupo hoy; el uso se guarda al final.
    const baseIA = await leerBase();
    const limite = excedeLimite(baseIA, "consulta_ia", acceso.sesion.user_id);
    if (limite) return respuestaLimite(limite);
    const ctx = contextoLLM(baseIA);
    const datos = esquema.parse(await request.json());
    const entrada = entradaOpinion(baseIA, datos.entidad_id, datos.entidad_tipo);
    if (!entrada) return NextResponse.json({ error: "Entidad no encontrada" }, { status: 404 });
    try {
      return NextResponse.json(await segundaOpinion(entrada, ctx));
    } finally {
      await guardarUsoLLM(acceso.sesion.user_id, "opinion", ctx);
    }
  } catch (error) {
    return errorServidor(error);
  }
}
