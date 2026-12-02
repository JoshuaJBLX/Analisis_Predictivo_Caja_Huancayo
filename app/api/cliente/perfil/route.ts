import { NextResponse } from "next/server";
import { z } from "zod";
import { autorizar, errorServidor } from "@/lib/api";
import { mutarBase } from "@/lib/db/store";
import { PREGUNTAS_53 } from "@/lib/perfil53";

/** Perfil 5.3 (auditoría A2, H-34): solo se aceptan las respuestas del cuestionario del plan,
 *  cada una como su categoría UCI exacta, más el ingreso y los gastos. cuota_sobre_ingreso y
 *  n_creditos_banco NO se reciben del navegador: se calculan al solicitar. */
const esquema = z.object({
  respuestas: z.object(Object.fromEntries(PREGUNTAS_53.map((p) => [
    p.feature,
    z.string().refine((v) => p.opciones.some((o) => o.categoria === v), { message: `Elige una opción válida en «${p.pregunta}»` }),
  ]))),
  ingreso_mensual_soles: z.number({ message: "Escribe tu ingreso mensual" })
    .min(100, "El ingreso mensual debe ser de al menos S/ 100").max(1_000_000, "Revisa tu ingreso mensual"),
  egreso_mensual_soles: z.number().min(0, "Los gastos no pueden ser negativos").max(1_000_000, "Revisa tus gastos mensuales"),
}).refine((d) => d.egreso_mensual_soles <= d.ingreso_mensual_soles, {
  message: "Tus gastos no pueden ser mayores que tu ingreso", path: ["egreso_mensual_soles"],
});

export async function POST(request: Request) {
  try {
    const acceso = await autorizar(["cliente"]);
    if ("respuesta" in acceso) return acceso.respuesta;
    const datos = esquema.parse(await request.json());
    const resultado = await mutarBase((db) => {
      const cliente = db.clientes.find((c) => c.id === acceso.sesion.cliente_id);
      if (!cliente) return { error: "Cliente no encontrado" };
      Object.assign(cliente, datos.respuestas, {
        ingreso_mensual_soles: Math.round(datos.ingreso_mensual_soles),
        egreso_mensual_soles: Math.round(datos.egreso_mensual_soles),
      });
      return { ok: true as const };
    });
    if ("error" in resultado) return NextResponse.json(resultado, { status: 404 });
    return NextResponse.json(resultado);
  } catch (error) {
    return errorServidor(error);
  }
}
