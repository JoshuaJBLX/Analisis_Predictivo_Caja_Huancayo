import { NextResponse } from "next/server";
import { z } from "zod";
import { autorizar, errorServidor } from "@/lib/api";
import { hoyLima } from "@/lib/config";
import { id, mutarBase } from "@/lib/db/store";
import { cargarFilasUCI, entrenarLogistica } from "@/lib/ml/entrenar";

const esquema = z.object({ semilla: z.number().int().min(1).optional() });

/** Capa 3: reentrena sobre los perfiles UCI con la misma partición estratificada.
 *  NUNCA sobrescribe ml/artifacts (métricas oficiales del C2). */
export async function POST(request: Request) {
  try {
    const acceso = await autorizar(["admin"]);
    if ("respuesta" in acceso) return acceso.respuesta;
    const { semilla } = esquema.parse(await request.json().catch(() => ({})));
    const filas = cargarFilasUCI();
    const { modelo, metricas } = entrenarLogistica(filas, semilla ?? 40129);
    const resultado = await mutarBase((db) => {
      const registro = {
        id: id(),
        tipo: "reentrenado_simulado" as const,
        fecha: hoyLima(),
        metricas: { ...metricas, nota: "Reentrenamiento local sobre UCI; no reemplaza las métricas oficiales del C2" },
        coeficientes: { ...modelo },
        activo: false,
        created_at: new Date().toISOString(),
      };
      db.modelos.push(registro);
      db.bitacora.push({
        id: id(), usuario_id: acceso.sesion.user_id, accion: "reentrenar_modelo",
        entidad: registro.id,
        detalle: `AUC ${metricas.auc.toFixed(3)} · semilla ${semilla ?? 40129} · ${filas.length} filas`,
        fecha: new Date().toISOString(), created_at: new Date().toISOString(),
      });
      return registro;
    });
    return NextResponse.json({ ok: true, modelo: resultado, metricas });
  } catch (error) {
    return errorServidor(error);
  }
}
