import { NextResponse } from "next/server";
import { z } from "zod";
import { autorizar, errorServidor } from "@/lib/api";
import { leerBase } from "@/lib/db/store";
import { segundaOpinion } from "@/lib/llm/servicio";

const esquema = z.object({ entidad_id: z.string().uuid(), entidad_tipo: z.enum(["cliente", "solicitud"]) });

export const maxDuration = 30;

export async function POST(request: Request) {
  try {
    const acceso = await autorizar(["analista", "admin"]);
    if ("respuesta" in acceso) return acceso.respuesta;
    const datos = esquema.parse(await request.json());
    const db = await leerBase();
    const cliente = datos.entidad_tipo === "cliente"
      ? db.clientes.find((c) => c.id === datos.entidad_id)
      : db.clientes.find((c) => c.id === db.solicitudes.find((s) => s.id === datos.entidad_id)?.cliente_id);
    const solicitud = db.solicitudes.find((s) => s.id === datos.entidad_id);
    if (!cliente) return NextResponse.json({ error: "Entidad no encontrada" }, { status: 404 });
    const resumen = [
      `Código ${cliente.codigo}, ${cliente.edad} años, región ${cliente.region} (supuesta)`,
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
