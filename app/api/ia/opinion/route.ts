import { NextResponse } from "next/server";
import { z } from "zod";
import { autorizar, errorServidor } from "@/lib/api";
import { leerBase, mutarBase } from "@/lib/db/store";
import { excedeLimite, registrarUso, respuestaLimite } from "@/lib/limites";
import { segundaOpinion } from "@/lib/llm/servicio";
import { REGIONES_PERU } from "@/lib/regiones";

const esquema = z.object({ entidad_id: z.string().uuid(), entidad_tipo: z.enum(["cliente", "solicitud"]) });

export const maxDuration = 30;

export async function POST(request: Request) {
  try {
    const acceso = await autorizar(["analista", "admin"]);
    if ("respuesta" in acceso) return acceso.respuesta;
    // Auditoría A5: tope diario de consultas a la IA (por usuario y para toda la demo).
    const limite = excedeLimite(await leerBase(), "consulta_ia", acceso.sesion.user_id);
    if (limite) return respuestaLimite(limite);
    await mutarBase((db) => registrarUso(db, "consulta_ia", acceso.sesion.user_id, "opinion"));
    const datos = esquema.parse(await request.json());
    const db = await leerBase();
    const cliente = datos.entidad_tipo === "cliente"
      ? db.clientes.find((c) => c.id === datos.entidad_id)
      : db.clientes.find((c) => c.id === db.solicitudes.find((s) => s.id === datos.entidad_id)?.cliente_id);
    const solicitud = db.solicitudes.find((s) => s.id === datos.entidad_id);
    if (!cliente) return NextResponse.json({ error: "Entidad no encontrada" }, { status: 404 });
    const resumen = [
      // A5: solo una región de la lista cerrada llega a la IA (los registros viejos eran texto libre).
      `Código ${cliente.codigo}, ${cliente.edad} años, región ${(REGIONES_PERU as readonly string[]).includes(cliente.region) ? cliente.region : "sin dato"} (supuesta)`,
      `Cuenta: ${cliente.estado_cuenta}; historial: ${cliente.historial_crediticio}`,
      `Ahorro: ${cliente.ahorro}; empleo: ${cliente.antiguedad_empleo} (${cliente.tipo_empleo})`,
      `Propósito: ${cliente.proposito}; vivienda: ${cliente.vivienda}; deudores: ${cliente.otros_deudores}`,
      `Ingreso mensual simulado S/ ${cliente.ingreso_mensual_soles}, egreso S/ ${cliente.egreso_mensual_soles}`,
      `Préstamos previos en el sistema: ${db.prestamos.filter((p) => p.cliente_id === cliente.id).length}`,
    ].join(". ");
    return NextResponse.json(await segundaOpinion({
      entidadId: datos.entidad_id, entidadTipo: datos.entidad_tipo, resumen,
      bandaML: solicitud?.banda ?? (cliente.segmento.startsWith("S1") ? "Alto" : "Bajo"),
      probML: solicitud?.prob_riesgo_bruta ?? 0.2,
    }));
  } catch (error) {
    return errorServidor(error);
  }
}
