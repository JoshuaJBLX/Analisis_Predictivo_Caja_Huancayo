import { NextResponse } from "next/server";
import { z } from "zod";
import { errorServidor } from "@/lib/api";
import { iniciarSesion } from "@/lib/auth";
import { CUENTAS_DEMO } from "@/lib/db/store";

/** Acceso demo de un clic (auditoría A2, H-32; decisión del grupo): el docente entra a cada rol
 *  sin conocer la contraseña. La contraseña vive solo en DEMO_PASSWORD del servidor y nunca se
 *  envía al navegador. Solo sirve para las 3 cuentas demo. */
const esquema = z.object({ rol: z.enum(["cliente", "analista", "admin"]) });

export async function POST(request: Request) {
  try {
    const { rol } = esquema.parse(await request.json());
    const password = process.env.DEMO_PASSWORD;
    const cuenta = CUENTAS_DEMO.find(([, r]) => r === rol);
    if (!password || !cuenta) {
      return NextResponse.json({ error: "El acceso demo no está configurado en este servidor." }, { status: 503 });
    }
    const sesion = await iniciarSesion(cuenta[0], password);
    if (!sesion) return NextResponse.json({ error: "No se pudo iniciar la sesión demo. Intenta de nuevo." }, { status: 503 });
    return NextResponse.json({ ok: true, sesion });
  } catch (error) {
    return errorServidor(error);
  }
}
