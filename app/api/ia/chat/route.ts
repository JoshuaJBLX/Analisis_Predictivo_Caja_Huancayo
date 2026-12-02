import { NextResponse } from "next/server";
import { z } from "zod";
import { autorizar, errorServidor } from "@/lib/api";
import { leerBase } from "@/lib/db/store";
import { excedeLimite, respuestaLimite } from "@/lib/limites";
import { contextoLLM, guardarUsoLLM } from "@/lib/llm/cupo";
import { ProveedorNoDisponible } from "@/lib/llm/proveedores";
import { ejecutarIntencion, redactarRespuesta } from "@/lib/llm/servicio";

const esquema = z.object({ mensaje: z.string().min(3).max(300) });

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
    const { mensaje } = esquema.parse(await request.json());
    const db = baseIA;
    try {
      const { datos, descripcion, intencion, conLLM } = await ejecutarIntencion(mensaje, db, ctx);
      const texto = await redactarRespuesta(mensaje, datos, intencion, ctx);
      return NextResponse.json({
        ok: true, disponible: conLLM, texto,
        descripcion: conLLM ? descripcion : `${descripcion} · sin IA generativa (regla de respaldo)`,
        datos,
      });
    } catch (error) {
      // H-33: sin claves, sin cupo o pregunta no reconocida → aviso claro, nunca error 500.
      if (error instanceof ProveedorNoDisponible) {
        return NextResponse.json({ ok: false, disponible: false, texto: error.message, descripcion: "IA generativa no disponible", datos: null });
      }
      throw error;
    } finally {
      await guardarUsoLLM(acceso.sesion.user_id, "chat", ctx);
    }
  } catch (error) {
    return errorServidor(error);
  }
}
