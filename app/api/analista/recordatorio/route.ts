import { NextResponse } from "next/server";
import { z } from "zod";
import { autorizar, errorServidor } from "@/lib/api";
import { hoyLima } from "@/lib/config";
import { id, mutarBase } from "@/lib/db/store";
import { excedeLimite } from "@/lib/limites";

const esquema = z.object({
  cuota_ids: z.array(z.string().uuid()).min(1).max(100),
  mensaje: z.string().max(200).optional(),
});

export async function POST(request: Request) {
  try {
    const acceso = await autorizar(["analista", "admin"]);
    if ("respuesta" in acceso) return acceso.respuesta;
    const datos = esquema.parse(await request.json());
    const resultado = await mutarBase((db) => {
      const limite = excedeLimite(db, "enviar_recordatorios", acceso.sesion.user_id);
      if (limite) return { error: limite, status: 429 as const, enviados: 0 };
      let enviados = 0;
      for (const cuotaId of datos.cuota_ids) {
        const cuota = db.cuotas.find((c) => c.id === cuotaId);
        if (!cuota) continue;
        const prestamo = db.prestamos.find((p) => p.id === cuota.prestamo_id);
        const perfil = db.perfiles.find((p) => p.cliente_id === prestamo?.cliente_id);
        cuota.recordatorio_enviado_en = new Date().toISOString();
        db.recordatorios.push({
          id: id(), cuota_id: cuota.id, analista_id: acceso.sesion.user_id,
          fecha: hoyLima(), canal: "app",
          mensaje: datos.mensaje ?? `Recordatorio: tu cuota ${cuota.numero} vence el ${cuota.fecha_vencimiento}`,
          leido: false, created_at: new Date().toISOString(),
        });
        if (perfil) {
          db.notificaciones.push({
            id: id(), usuario_id: perfil.user_id, tipo: "recordatorio",
            texto: `Tu cuota ${cuota.numero} vence el ${cuota.fecha_vencimiento}. Paga desde tu billetera.`,
            leido: false, created_at: new Date().toISOString(),
          });
        }
        enviados++;
      }
      db.bitacora.push({
        id: id(), usuario_id: acceso.sesion.user_id, accion: "enviar_recordatorios",
        entidad: `${enviados} cuotas`, detalle: datos.mensaje ?? "recordatorio automático",
        fecha: new Date().toISOString(), created_at: new Date().toISOString(),
      });
      return { enviados };
    });
    if ("error" in resultado) return NextResponse.json({ error: resultado.error }, { status: 429 });
    return NextResponse.json({ ok: true, ...resultado });
  } catch (error) {
    return errorServidor(error);
  }
}
