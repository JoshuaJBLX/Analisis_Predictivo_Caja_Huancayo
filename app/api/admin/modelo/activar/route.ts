import { NextResponse } from "next/server";
import { z } from "zod";
import { autorizar, errorServidor } from "@/lib/api";
import { id, mutarBase } from "@/lib/db/store";

const esquema = z.object({ modelo_id: z.string().min(1).max(64) });

/** Activa exactamente un modelo y sincroniza la versión del estado del sistema. */
export async function POST(request: Request) {
  try {
    const acceso = await autorizar(["admin"]);
    if ("respuesta" in acceso) return acceso.respuesta;
    const { modelo_id } = esquema.parse(await request.json());
    const resultado = await mutarBase((db) => {
      const objetivo = db.modelos.find((m) => m.id === modelo_id);
      if (!objetivo) return { error: "Modelo no encontrado" };
      for (const modelo of db.modelos) modelo.activo = modelo.id === modelo_id;
      const estado = db.estado_sistema[0];
      if (estado) {
        estado.version_modelo_activo = objetivo.tipo === "oficial_uci" ? "oficial_uci_v1" : objetivo.id;
      }
      db.bitacora.push({
        id: id(), usuario_id: acceso.sesion.user_id, accion: "activar_modelo",
        entidad: modelo_id, detalle: objetivo.tipo,
        fecha: new Date().toISOString(), created_at: new Date().toISOString(),
      });
      return { modelo: objetivo };
    });
    if ("error" in resultado) return NextResponse.json(resultado, { status: 400 });
    return NextResponse.json({ ok: true, ...resultado });
  } catch (error) {
    return errorServidor(error);
  }
}
