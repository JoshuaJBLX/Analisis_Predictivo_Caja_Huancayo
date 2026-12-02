import { fechaLimaDe, hoyLima } from "@/lib/config";
import { id, mutarBase } from "@/lib/db/store";
import { registrarUso } from "@/lib/limites";
import { proveedoresDisponibles, type Llamada } from "@/lib/llm/proveedores";
import type { Database, ProveedorIA } from "@/lib/types";

/** Auditoría A6 (plan 5.6; H-10): contador del cupo de los proveedores de IA.
 *  Cada pedido HTTP real queda en la bitácora (`llamada_llm`), así el admin ve el cupo usado hoy
 *  y el sistema deja de llamar a un proveedor que ya agotó su cupo (pasa al de respaldo o al
 *  «modo demo» con opiniones guardadas) en vez de recibir errores 429.
 *
 *  Límites verificados el 2026-11-30:
 *  · OpenRouter, modelos `:free`: 20 pedidos/minuto y 50 pedidos/día sin créditos comprados
 *    (1 000/día con ≥ 10 créditos). https://openrouter.ai/docs/api-reference/limits
 *  · Gemini: el límite gratuito depende del modelo y del proyecto y solo se ve en AI Studio
 *    (la página oficial ya no publica la tabla). Se usa un tope INTERNO conservador. */
export const ACCION_LLAMADA = "llamada_llm";

export function limiteDiario(proveedor: ProveedorIA): number {
  const valor = proveedor === "openrouter" ? process.env.OPENROUTER_LIMITE_DIARIO : process.env.GEMINI_LIMITE_DIARIO;
  const numero = Number(valor);
  if (Number.isFinite(numero) && numero > 0) return numero;
  return proveedor === "openrouter" ? 50 : 100;
}

export function usoLLMHoy(db: Database): Record<ProveedorIA, { usadas: number; limite: number }> {
  const hoy = hoyLima();
  const usadas = (p: ProveedorIA) => db.bitacora.filter((b) => b.accion === ACCION_LLAMADA && b.entidad === p
    && fechaLimaDe(b.fecha) === hoy).length;
  return {
    openrouter: { usadas: usadas("openrouter"), limite: limiteDiario("openrouter") },
    gemini: { usadas: usadas("gemini"), limite: limiteDiario("gemini") },
  };
}

export interface ContextoLLM {
  /** Proveedores con clave y con cupo hoy, en orden OpenRouter → Gemini. */
  proveedores: ProveedorIA[];
  /** Proveedores con clave pero sin cupo hoy. */
  agotados: ProveedorIA[];
  /** Pedidos hechos durante esta solicitud (se guardan al final). */
  registro: Llamada[];
}

export function contextoLLM(db: Database): ContextoLLM {
  const uso = usoLLMHoy(db);
  const conClave = proveedoresDisponibles();
  return {
    proveedores: conClave.filter((p) => uso[p].usadas < uso[p].limite),
    agotados: conClave.filter((p) => uso[p].usadas >= uso[p].limite),
    registro: [],
  };
}

/** Guarda en UNA escritura la consulta (tope de A5) y los pedidos hechos a los proveedores. */
export async function guardarUsoLLM(usuarioId: string, origen: string, ctx: ContextoLLM): Promise<void> {
  await mutarBase((db) => {
    registrarUso(db, "consulta_ia", usuarioId, origen);
    for (const l of ctx.registro) {
      db.bitacora.push({
        id: id(), usuario_id: usuarioId, accion: ACCION_LLAMADA, entidad: l.proveedor,
        detalle: l.ok ? `${origen} · ok` : `${origen} · error ${l.status ?? "red"}`,
        fecha: new Date().toISOString(), created_at: new Date().toISOString(),
      });
    }
  });
}
