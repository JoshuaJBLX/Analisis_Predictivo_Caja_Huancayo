import { NextResponse } from "next/server";
import { autorizar, errorServidor } from "@/lib/api";
import { leerBase, mutarBase } from "@/lib/db/store";
import { exportarEstrella } from "@/lib/export/estrella";

export async function POST() {
  try {
    const acceso = await autorizar(["admin"]);
    if ("respuesta" in acceso) return acceso.respuesta;
    const db = await leerBase();
    const resultado = await exportarEstrella(db);
    await mutarBase((copia) => {
      copia.bitacora.push({
        id: crypto.randomUUID(), usuario_id: acceso.sesion.user_id, accion: "exportar_powerbi",
        entidad: resultado.nombre, detalle: `${resultado.archivos.length} archivos`,
        fecha: new Date().toISOString(), created_at: new Date().toISOString(),
      });
    });
    return new NextResponse(new Uint8Array(resultado.buffer), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${resultado.nombre}"`,
      },
    });
  } catch (error) {
    return errorServidor(error);
  }
}
