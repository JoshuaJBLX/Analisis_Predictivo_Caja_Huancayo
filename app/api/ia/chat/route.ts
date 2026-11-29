import { NextResponse } from "next/server";
import { z } from "zod";
import { autorizar, errorServidor } from "@/lib/api";
import { leerBase } from "@/lib/db/store";
import { ejecutarIntencion, redactarRespuesta } from "@/lib/llm/servicio";

const esquema = z.object({ mensaje: z.string().min(3).max(300) });

export const maxDuration = 30;

export async function POST(request: Request) {
  try {
    const acceso = await autorizar(["analista", "admin"]);
    if ("respuesta" in acceso) return acceso.respuesta;
    const { mensaje } = esquema.parse(await request.json());
    const db = await leerBase();
    const { datos, descripcion } = await ejecutarIntencion(mensaje, db);
    const texto = await redactarRespuesta(mensaje, datos);
    return NextResponse.json({ ok: true, texto, descripcion, datos });
  } catch (error) {
    return errorServidor(error);
  }
}
