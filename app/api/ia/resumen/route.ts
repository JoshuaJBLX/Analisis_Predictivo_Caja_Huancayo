import { NextResponse } from "next/server";
import { autorizar, errorServidor } from "@/lib/api";
import { leerBase } from "@/lib/db/store";
import { resumenCartera } from "@/lib/llm/servicio";

export const maxDuration = 30;

export async function POST() {
  try {
    const acceso = await autorizar(["analista", "admin"]);
    if ("respuesta" in acceso) return acceso.respuesta;
    const db = await leerBase();
    const ultimo = db.kpi_diario.at(-1);
    const resumen = [
      `Fecha: ${ultimo?.fecha ?? "sin datos"}`,
      `Mora simulada: ${(ultimo?.mora_simulada ?? 0).toFixed(2)}% (meta propuesta 4,0%)`,
      `Cuotas exigibles: ${ultimo?.cuotas_exigibles ?? 0}; vencidas: ${ultimo?.cuotas_vencidas ?? 0}`,
      `Pagadas a tiempo: ${ultimo?.cuotas_pagadas_tiempo ?? 0}; en riesgo: ${ultimo?.cuotas_en_riesgo ?? 0}`,
      `Recordatorios enviados: ${ultimo?.recordatorios ?? 0}`,
      `Clientes: ${db.clientes.length}; préstamos vigentes: ${db.prestamos.filter((p) => p.estado === "vigente").length}`,
    ].join(". ");
    return NextResponse.json(await resumenCartera(resumen));
  } catch (error) {
    return errorServidor(error);
  }
}
