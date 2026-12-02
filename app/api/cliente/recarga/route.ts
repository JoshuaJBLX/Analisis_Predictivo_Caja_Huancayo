import { NextResponse } from "next/server";
import { z } from "zod";
import { autorizar, errorServidor } from "@/lib/api";
import { id, mutarBase } from "@/lib/db/store";
import { redondear } from "@/lib/generador/amortizacion";
import { hoyLima } from "@/lib/config";
import { excedeLimite } from "@/lib/limites";

const esquema = z.object({ monto: z.number().min(50).max(5000) });

export async function POST(request: Request) {
  try {
    const acceso = await autorizar(["cliente"]);
    if ("respuesta" in acceso) return acceso.respuesta;
    const { monto } = esquema.parse(await request.json());
    const resultado = await mutarBase((db) => {
      const limite = excedeLimite(db, "recargar_billetera", acceso.sesion.user_id);
      if (limite) return { error: limite, status: 429 };
      const billetera = db.billeteras.find((b) => b.cliente_id === acceso.sesion.cliente_id);
      if (!billetera) return { error: "No se encontró la billetera" };
      const saldo = redondear(billetera.saldo + monto);
      billetera.saldo = saldo;
      billetera.actualizado_al = new Date().toISOString();
      db.movimientos.push({
        id: id(), billetera_id: billetera.id, fecha: hoyLima(), tipo: "recarga", monto,
        medio: "cajero simulado", saldo_resultante: saldo,
        descripcion: "Recarga en cajero simulado", created_at: new Date().toISOString(),
      });
      db.notificaciones.push({
        id: id(), usuario_id: acceso.sesion.user_id, tipo: "recarga",
        texto: `Recarga de S/ ${monto.toFixed(2)} registrada`, leido: false,
        created_at: new Date().toISOString(),
      });
      db.bitacora.push({
        id: id(), usuario_id: acceso.sesion.user_id, accion: "recargar_billetera",
        entidad: billetera.id, detalle: `S/ ${monto.toFixed(2)}`,
        fecha: new Date().toISOString(), created_at: new Date().toISOString(),
      });
      return { saldo };
    });
    if ("error" in resultado) {
      return NextResponse.json({ error: resultado.error }, { status: "status" in resultado && resultado.status === 429 ? 429 : 400 });
    }
    return NextResponse.json({ ok: true, ...resultado });
  } catch (error) {
    return errorServidor(error);
  }
}
