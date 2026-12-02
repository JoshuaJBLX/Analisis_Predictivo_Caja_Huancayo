import { NextResponse } from "next/server";
import { z } from "zod";
import { autorizar, errorServidor } from "@/lib/api";
import { leerBase, mutarBase } from "@/lib/db/store";
import { excedeLimite, registrarUso, respuestaLimite } from "@/lib/limites";
import { ProveedorNoDisponible } from "@/lib/llm/proveedores";
import { ejecutarIntencion, redactarRespuesta } from "@/lib/llm/servicio";

const esquema = z.object({ mensaje: z.string().min(3).max(300) });

export const maxDuration = 30;

export async function POST(request: Request) {
  try {
    const acceso = await autorizar(["analista", "admin"]);
    if ("respuesta" in acceso) return acceso.respuesta;
    // Auditoría A5: tope diario de consultas a la IA (por usuario y para toda la demo).
    const limite = excedeLimite(await leerBase(), "consulta_ia", acceso.sesion.user_id);
    if (limite) return respuestaLimite(limite);
    await mutarBase((db) => registrarUso(db, "consulta_ia", acceso.sesion.user_id, "chat"));
    const { mensaje } = esquema.parse(await request.json());
    const db = await leerBase();
    try {
      const { datos, descripcion, intencion, conLLM } = await ejecutarIntencion(mensaje, db);
      const texto = await redactarRespuesta(mensaje, datos, intencion);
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
    }
  } catch (error) {
    return errorServidor(error);
  }
}
