import { NextResponse } from "next/server";
import { registrarCliente } from "@/lib/auth";
import { errorServidor } from "@/lib/api";
import { z } from "zod";

const esquema = z.object({
  email: z.email(), password: z.string().min(8),
  nombres: z.string().min(2).max(80), apellidos: z.string().min(2).max(80),
  fecha_nacimiento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  region: z.string().min(2).max(60),
});

export async function POST(request: Request) {
  try {
    const datos = esquema.parse(await request.json());
    const resultado = await registrarCliente(datos);
    if (!resultado.ok) return NextResponse.json({ error: resultado.error }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorServidor(error);
  }
}
