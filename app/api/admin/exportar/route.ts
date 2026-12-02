import { autorizar, errorServidor } from "@/lib/api";
import { leerBase, mutarBase } from "@/lib/db/store";
import { exportarEstrella } from "@/lib/export/estrella";
import { respuestaDescarga } from "@/lib/export/respuesta";

// Auditoría A10 (H-88): tope explícito = máximo del plan Hobby de Vercel con Fluid compute.
// El bloqueo de la base dura 280 s (lib/db/store.ts), así que siempre se libera antes.
export const maxDuration = 300;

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
    // A10 (H-89): por partes, para no chocar con el tope de 4,5 MB de Vercel.
    return respuestaDescarga(new Uint8Array(resultado.buffer), resultado.nombre);
  } catch (error) {
    return errorServidor(error);
  }
}
