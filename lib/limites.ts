import { NextResponse } from "next/server";
import { fechaLimaDe, hoyLima } from "@/lib/config";
import { id } from "@/lib/db/store";
import type { Database } from "@/lib/types";

/** Auditoría A5 (plan A5.5; H-32): protección básica contra abuso. Cualquiera puede entrar como
 *  admin con el acceso demo de un clic, así que las acciones costosas tienen un tope diario.
 *  Los usos se cuentan en la bitácora (una fila por uso, con la fecha de Lima), que ya existe en
 *  los dos modos de datos y que solo el admin puede leer.
 *
 *  `porUsuario`: tope por cuenta y día. `global`: tope para toda la demo por día (protege la base
 *  de 500 MB y el cupo gratuito de los proveedores de IA, que es por clave, no por usuario). */
export const LIMITES = {
  generar_corrida: { porUsuario: 5, global: 10, texto: "generar carteras" },
  reentrenar_modelo: { porUsuario: 10, global: 20, texto: "reentrenar el modelo" },
  consulta_ia: { porUsuario: 40, global: 150, texto: "consultas a la IA generativa" },
  recargar_billetera: { porUsuario: 20, global: 500, texto: "recargas" },
  crear_solicitud: { porUsuario: 10, global: 200, texto: "solicitudes de crédito" },
  enviar_recordatorios: { porUsuario: 30, global: 100, texto: "envíos de recordatorios" },
  registro: { porUsuario: Number.POSITIVE_INFINITY, global: 50, texto: "registros de cuentas nuevas" },
} as const;

export type AccionLimitada = keyof typeof LIMITES;

function usosDeHoy(db: Database, accion: AccionLimitada, usuarioId?: string): number {
  const hoy = hoyLima();
  return db.bitacora.filter((b) => b.accion === accion && (!usuarioId || b.usuario_id === usuarioId)
    && fechaLimaDe(b.fecha) === hoy).length;
}

/** Usos de hoy de una acción (para mostrar el cupo en el panel de admin). */
export function usoDiario(db: Database, accion: AccionLimitada, usuarioId?: string) {
  const limite = LIMITES[accion];
  return { usados: usosDeHoy(db, accion, usuarioId), limite: usuarioId ? limite.porUsuario : limite.global };
}

/** Devuelve el mensaje de error si la cuenta o la demo ya llegaron al tope de hoy; si no, null. */
export function excedeLimite(db: Database, accion: AccionLimitada, usuarioId: string): string | null {
  const limite = LIMITES[accion];
  if (usosDeHoy(db, accion) >= limite.global) {
    return `La demo llegó al límite diario de ${limite.texto} (${limite.global} por día). Vuelve a intentarlo mañana.`;
  }
  if (usosDeHoy(db, accion, usuarioId) >= limite.porUsuario) {
    return `Llegaste al límite diario de ${limite.texto} (${limite.porUsuario} por día en esta demo). Vuelve a intentarlo mañana.`;
  }
  return null;
}

/** Registra un uso en la bitácora (dentro de `mutarBase`). */
export function registrarUso(db: Database, accion: AccionLimitada, usuarioId: string, detalle: string): void {
  db.bitacora.push({
    id: id(), usuario_id: usuarioId, accion, entidad: accion, detalle,
    fecha: new Date().toISOString(), created_at: new Date().toISOString(),
  });
}

/** Respuesta 429 con el mensaje en español. */
export function respuestaLimite(mensaje: string): NextResponse {
  return NextResponse.json({ error: mensaje }, { status: 429 });
}
