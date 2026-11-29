import { NextResponse } from "next/server";
import { z } from "zod";
import { autorizar, errorServidor } from "@/lib/api";
import { hoyLima } from "@/lib/config";
import { id, mutarBase } from "@/lib/db/store";
import { cronograma } from "@/lib/generador/amortizacion";
import { Bernoulli, crearPrng, semillaDesde } from "@/lib/generador/prng";

const esquema = z.object({
  solicitud_id: z.string().uuid(),
  decision: z.enum(["aprobada", "observada", "rechazada"]),
  motivo: z.string().max(300).optional(),
});

export async function POST(request: Request) {
  try {
    const acceso = await autorizar(["analista", "admin"]);
    if ("respuesta" in acceso) return acceso.respuesta;
    const datos = esquema.parse(await request.json());
    const resultado = await mutarBase((db) => {
      const solicitud = db.solicitudes.find((s) => s.id === datos.solicitud_id);
      if (!solicitud) return { error: "Solicitud no encontrada" };
      if (solicitud.estado !== "pendiente" && solicitud.estado !== "observada") return { error: "La solicitud ya fue decidida" };
      solicitud.estado = datos.decision;
      solicitud.analista_id = acceso.sesion.user_id;
      solicitud.motivo = datos.motivo ?? "";
      solicitud.decidida_en = new Date().toISOString();
      if (datos.decision === "aprobada") {
        const plan = cronograma({
          monto: solicitud.monto, tea: solicitud.tea, frecuencia: solicitud.frecuencia,
          n_cuotas: solicitud.n_cuotas, fecha_desembolso: hoyLima(),
        });
        const prestamo = {
          id: id(), cliente_id: solicitud.cliente_id, solicitud_id: solicitud.id,
          producto_id: solicitud.producto_id, monto: solicitud.monto, tea: solicitud.tea,
          plazo_meses: solicitud.plazo_meses, frecuencia: solicitud.frecuencia,
          n_cuotas: solicitud.n_cuotas, fecha_desembolso: hoyLima(), estado: "vigente" as const,
          banda: solicitud.banda, segmento: solicitud.segmento,
          // Variable latente simulada solo en servidor, sorteada con la probabilidad calibrada.
          destino_latente: Bernoulli(crearPrng(semillaDesde(`destino-${solicitud.id}`)), solicitud.prob_calibrada)
            ? "moroso" as const : "pagador" as const,
          created_at: new Date().toISOString(),
        };
        db.prestamos.push(prestamo);
        for (const c of plan) {
          db.cuotas.push({
            id: id(), prestamo_id: prestamo.id, numero: c.numero,
            fecha_vencimiento: c.fecha_vencimiento, capital: c.capital, interes: c.interes,
            monto: c.monto, estado: "pendiente", monto_pagado: 0, dias_atraso: 0,
            created_at: new Date().toISOString(),
          });
        }
        const billetera = db.billeteras.find((b) => b.cliente_id === solicitud.cliente_id);
        if (billetera) {
          billetera.saldo = Math.round((billetera.saldo + solicitud.monto) * 100) / 100;
          billetera.actualizado_al = new Date().toISOString();
          db.movimientos.push({
            id: id(), billetera_id: billetera.id, fecha: hoyLima(), tipo: "desembolso",
            monto: solicitud.monto, medio: "automático", saldo_resultante: billetera.saldo,
            descripcion: "Desembolso de préstamo aprobado", created_at: new Date().toISOString(),
          });
        }
        const perfil = db.perfiles.find((p) => p.cliente_id === solicitud.cliente_id);
        if (perfil) {
          db.notificaciones.push({
            id: id(), usuario_id: perfil.user_id, tipo: "aprobacion",
            texto: "Tu préstamo fue aprobado y desembolsado a tu billetera",
            leido: false, created_at: new Date().toISOString(),
          });
        }
      }
      db.notificaciones.push({
        id: id(), usuario_id: acceso.sesion.user_id, tipo: "decision",
        texto: `Solicitud ${solicitud.id.slice(0, 8)} marcada como ${datos.decision}`,
        leido: false, created_at: new Date().toISOString(),
      });
      db.bitacora.push({
        id: id(), usuario_id: acceso.sesion.user_id, accion: "decidir_solicitud",
        entidad: solicitud.id, detalle: `${datos.decision} · ${datos.motivo ?? "sin motivo"}`,
        fecha: new Date().toISOString(), created_at: new Date().toISOString(),
      });
      return { estado: solicitud.estado };
    });
    if ("error" in resultado) return NextResponse.json(resultado, { status: 400 });
    return NextResponse.json({ ok: true, ...resultado });
  } catch (error) {
    return errorServidor(error);
  }
}
