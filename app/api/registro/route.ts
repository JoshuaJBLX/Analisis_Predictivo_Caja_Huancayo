import { NextResponse } from "next/server";
import { registrarCliente } from "@/lib/auth";
import { leerBase, mutarBase } from "@/lib/db/store";
import { excedeLimite, registrarUso, respuestaLimite } from "@/lib/limites";
import { REGIONES_PERU } from "@/lib/regiones";
import { errorServidor } from "@/lib/api";
import { z } from "zod";

// Auditoría A5: largos máximos y región de una lista cerrada (antes texto libre que llegaba a la IA).
const esquema = z.object({
  email: z.email().max(254), password: z.string().min(8).max(128),
  nombres: z.string().trim().min(2).max(80), apellidos: z.string().trim().min(2).max(80),
  fecha_nacimiento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  region: z.enum(REGIONES_PERU, { message: "Elige una región del Perú" }),
});

export async function POST(request: Request) {
  try {
    const datos = esquema.parse(await request.json());
    // Tope global de cuentas nuevas por día: el registro es público.
    const limite = excedeLimite(await leerBase(), "registro", "publico");
    if (limite) return respuestaLimite(limite);
    const resultado = await registrarCliente(datos);
    if (!resultado.ok) return NextResponse.json({ error: resultado.error }, { status: 400 });
    await mutarBase((db) => registrarUso(db, "registro", "publico", "cuenta de cliente nueva"));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorServidor(error);
  }
}
