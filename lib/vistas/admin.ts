/** Auditoría A12 (H-37): datos del panel de administración que pide el plan maestro (§6 y
 *  Prompt de admin): historial de corridas, tamaño aproximado de la base y bitácora con filtro. */
import type { Corrida, Database } from "@/lib/types";
import { estimarFilas, filasDeNegocio } from "@/lib/generador/cartera";
import { textoUrl, type ParametrosUrl } from "@/lib/paginacion";

export const LIMITE_BITACORA = 20;
export const LIMITE_HISTORIAL = 10;

/** Tamaño aproximado de la base en MB (mismo cálculo que el aviso del generador: ≈ 470 bytes
 *  por fila de negocio con índices, medido en Supabase en A4, más ≈ 12 MB fijos del proyecto). */
export function tamanoAproximadoMb(db: Database): number {
  return estimarFilas(0, filasDeNegocio(db)).mbBaseDespues;
}

/** Últimas corridas del generador, de la más reciente a la más antigua. */
export function historialCorridas(db: Database, limite = LIMITE_HISTORIAL): Corrida[] {
  return db.corridas_generador
    .slice()
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, limite);
}

/** Bitácora filtrada por acción (?accion=…), más reciente primero. Solo se aceptan acciones
 *  que existen en la bitácora; cualquier otro valor se ignora. */
export function bitacoraFiltrada(db: Database, parametros: ParametrosUrl, limite = LIMITE_BITACORA) {
  const acciones = [...new Set(db.bitacora.map((b) => b.accion))].sort();
  const pedida = textoUrl(parametros, "accion", 40);
  const accion = acciones.includes(pedida) ? pedida : "";
  const coinciden = db.bitacora
    .filter((b) => !accion || b.accion === accion)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  return { acciones, accion, total: coinciden.length, filas: coinciden.slice(0, limite) };
}
