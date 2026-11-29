import { NextResponse } from "next/server";
import { z } from "zod";
import { autorizar, errorServidor } from "@/lib/api";
import { hoyLima } from "@/lib/config";
import { id, mutarBase } from "@/lib/db/store";
import { redondear } from "@/lib/generador/amortizacion";

const esquema = z.object({ cuota_id: z.string().uuid() });

export async function POST(request: Request) {
  try {
    const acceso = await autorizar(["cliente"]);
    if ("respuesta" in acceso) return acceso.respuesta;
    const { cuota_id } = esquema.parse(await request.json());
    const resultado = await mutarBase((db) => {
      const cuota = db.cuotas.find((c) => c.id === cuota_id);
      const prestamo = db.prestamos.find((p) => p.id === cuota?.prestamo_id);
      if (!cuota || !prestamo || prestamo.cliente_id !== acceso.sesion.cliente_id) {
        return { error: "Cuota no encontrada" };
      }
      if (cuota.estado === "pagada" || cuota.estado === "pagada_tarde") return { error: "La cuota ya está pagada" };
      const billetera = db.billeteras.find((b) => b.cliente_id === acceso.sesion.cliente_id);
      if (!billetera) return { error: "No se encontró la billetera" };
      if (billetera.saldo < cuota.monto) {
        return { error: `Saldo insuficiente: tienes S/ ${billetera.saldo.toFixed(2)} y la cuota cuesta S/ ${cuota.monto.toFixed(2)}. Recarga desde el cajero simulado.` };
      }
      billetera.saldo = redondear(billetera.saldo - cuota.monto);
      billetera.actualizado_al = new Date().toISOString();
      const atraso = Math.max(0, Math.round((Date.parse(`${hoyLima()}T00:00:00Z`) - Date.parse(`${cuota.fecha_vencimiento}T00:00:00Z`)) / 86400000));
      cuota.estado = atraso > 0 ? "pagada_tarde" : "pagada";
      cuota.fecha_pago = hoyLima();
      cuota.monto_pagado = cuota.monto;
      cuota.dias_atraso = atraso;
      db.movimientos.push({
        id: id(), billetera_id: billetera.id, fecha: hoyLima(), tipo: "pago_cuota",
        monto: cuota.monto, medio: "transferencia simulada", saldo_resultante: billetera.saldo,
        cuota_id: cuota.id, descripcion: `Cuota ${cuota.numero}`, created_at: new Date().toISOString(),
      });
      db.notificaciones.push({
        id: id(), usuario_id: acceso.sesion.user_id, tipo: "pago",
        texto: `Pago de la cuota ${cuota.numero} por S/ ${cuota.monto.toFixed(2)} registrado`,
        leido: false, created_at: new Date().toISOString(),
      });
      db.bitacora.push({
        id: id(), usuario_id: acceso.sesion.user_id, accion: "pagar_cuota", entidad: cuota.id,
        detalle: `S/ ${cuota.monto.toFixed(2)} · ${cuota.estado}`,
        fecha: new Date().toISOString(), created_at: new Date().toISOString(),
      });
      return { saldo: billetera.saldo, estado: cuota.estado };
    });
    if ("error" in resultado) return NextResponse.json(resultado, { status: 400 });
    return NextResponse.json({ ok: true, ...resultado });
  } catch (error) {
    return errorServidor(error);
  }
}
