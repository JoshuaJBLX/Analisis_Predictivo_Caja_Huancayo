import { NextResponse } from "next/server";
import { iniciarSesion } from "@/lib/auth";
import { errorServidor } from "@/lib/api";
import { z } from "zod";

const esquema = z.object({ email: z.email(), password: z.string().min(1) });

export async function POST(request: Request) {
  try {
    const datos = esquema.parse(await request.json());
    const sesion = await iniciarSesion(datos.email, datos.password);
    if (!sesion) return NextResponse.json({ error: "Correo o contraseña incorrectos" }, { status: 401 });
    return NextResponse.json({ ok: true, sesion });
  } catch (error) {
    return errorServidor(error);
  }
}
