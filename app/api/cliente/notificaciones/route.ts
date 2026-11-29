import { NextResponse } from "next/server";
import { autorizar, errorServidor } from "@/lib/api";
import { mutarBase } from "@/lib/db/store";

export async function POST() {
  try {
    const acceso = await autorizar();
    if ("respuesta" in acceso) return acceso.respuesta;
    await mutarBase((db) => {
      for (const n of db.notificaciones) {
        if (n.usuario_id === acceso.sesion.user_id) n.leido = true;
      }
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorServidor(error);
  }
}
