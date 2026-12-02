import { NextResponse } from "next/server";
import { z } from "zod";
import { autorizar, errorServidor } from "@/lib/api";
import { hoyLima } from "@/lib/config";
import { id, leerBase, mutarBase } from "@/lib/db/store";
import { resumenOficial } from "@/lib/ml/artifacts";
import { entrenarLogistica, filasDeCartera } from "@/lib/ml/entrenar";
import { excedeLimite, respuestaLimite } from "@/lib/limites";

// Auditoría A10 (H-88): tope explícito = máximo del plan Hobby de Vercel con Fluid compute.
// El bloqueo de la base dura 280 s (lib/db/store.ts), así que siempre se libera antes.
export const maxDuration = 300;

const esquema = z.object({ semilla: z.number().int().min(1).max(2147483647).optional() });

export async function POST(request: Request) {
  try {
    // Capa 3 (plan 5.4; auditoría A3, H-40): reentrena con la CARTERA SIMULADA ACTUAL y nunca
    // reemplaza al modelo oficial ni toca ml/artifacts.
    const acceso = await autorizar(["admin"]);
    if ("respuesta" in acceso) return acceso.respuesta;
    const { semilla } = esquema.parse(await request.json().catch(() => ({})));
    const base = await leerBase();
    const limite = excedeLimite(base, "reentrenar_modelo", acceso.sesion.user_id);
    if (limite) return respuestaLimite(limite);
    const filas = filasDeCartera(base, hoyLima());
    const positivos = filas.filter((f) => f.mal_pagador === 1).length;
    if (filas.length < 100 || positivos < 15 || filas.length - positivos < 15) {
      return NextResponse.json({
        error: `La cartera simulada todavía es chica para reentrenar (${filas.length} préstamos, ${positivos} con más de 30 días de atraso). Genera más clientes y vuelve a intentar.`,
      }, { status: 400 });
    }
    const { modelo, metricas } = entrenarLogistica(filas, semilla ?? 40129);
    const oficial = resumenOficial();
    const resultado = await mutarBase((db) => {
      const registro = {
        id: id(),
        tipo: "reentrenado_simulado" as const,
        fecha: hoyLima(),
        metricas: {
          ...metricas,
          datos: "cartera simulada",
          n_prestamos: filas.length,
          n_con_atraso_mayor_30: positivos,
          nota: "Prueba de consistencia sobre datos simulados. No mide precisión real. Demuestra que el sistema puede reentrenarse cuando lleguen datos reales de la Caja.",
        },
        coeficientes: { ...modelo },
        activo: false,
        created_at: new Date().toISOString(),
      };
      db.modelos.push(registro);
      db.bitacora.push({
        id: id(), usuario_id: acceso.sesion.user_id, accion: "reentrenar_modelo",
        entidad: registro.id,
        detalle: `Cartera simulada: ${filas.length} préstamos (${positivos} con > 30 días de atraso) · AUC ${metricas.auc.toFixed(3)} · semilla ${semilla ?? 40129}`,
        fecha: new Date().toISOString(), created_at: new Date().toISOString(),
      });
      return registro;
    });
    return NextResponse.json({ ok: true, modelo: resultado, metricas, oficial });
  } catch (error) {
    return errorServidor(error);
  }
}
