import type { EntradaOpinion } from "@/lib/llm/servicio";
import { REGIONES_PERU } from "@/lib/regiones";
import type { Database } from "@/lib/types";

/** Arma lo que se envía a la IA para la segunda opinión de un cliente o una solicitud.
 *  Solo categorías del perfil, edad, ingresos y conteos: sin nombres, DNI ni correos. Lo usan la
 *  ruta /api/ia/opinion y el precálculo del modo demo (auditoría A6), para que sea idéntico. */
export function entradaOpinion(db: Database, entidadId: string, entidadTipo: "cliente" | "solicitud"): EntradaOpinion | null {
  const solicitud = entidadTipo === "solicitud" ? db.solicitudes.find((s) => s.id === entidadId) : undefined;
  const cliente = db.clientes.find((c) => c.id === (entidadTipo === "cliente" ? entidadId : solicitud?.cliente_id));
  if (!cliente) return null;
  const resumen = [
    // A5: solo una región de la lista cerrada llega a la IA (los registros viejos eran texto libre).
    `Código ${cliente.codigo}, ${cliente.edad} años, región ${(REGIONES_PERU as readonly string[]).includes(cliente.region) ? cliente.region : "sin dato"} (supuesta)`,
    `Cuenta: ${cliente.estado_cuenta}; historial: ${cliente.historial_crediticio}`,
    `Ahorro: ${cliente.ahorro}; empleo: ${cliente.antiguedad_empleo} (${cliente.tipo_empleo})`,
    `Propósito: ${cliente.proposito}; vivienda: ${cliente.vivienda}; deudores: ${cliente.otros_deudores}`,
    `Ingreso mensual simulado S/ ${cliente.ingreso_mensual_soles}, egreso S/ ${cliente.egreso_mensual_soles}`,
    `Préstamos previos en el sistema: ${db.prestamos.filter((p) => p.cliente_id === cliente.id).length}`,
  ].join(". ");
  return {
    entidadId, entidadTipo, resumen,
    bandaML: solicitud?.banda ?? (cliente.segmento.startsWith("S1") ? "Alto" : "Bajo"),
    probML: solicitud?.prob_riesgo_bruta ?? 0.2,
  };
}
