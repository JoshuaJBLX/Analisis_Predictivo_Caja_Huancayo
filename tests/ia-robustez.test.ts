/** Auditoría A6 (plan A6.2 y A6.3): robustez de la IA generativa para la demo.
 *  Se simulan los proveedores con `fetch` falso: sin claves, clave inválida, tiempo agotado,
 *  cupo agotado (429) y respuesta que no es JSON. En todos los casos hay respaldo OpenRouter →
 *  Gemini o el aviso «IA generativa no disponible», y nada se rompe. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database, OpinionIA } from "@/lib/types";

type Respuesta = { status: number; cuerpo?: unknown; colgar?: boolean };
let guion: Record<"openrouter" | "gemini", Respuesta[]> = { openrouter: [], gemini: [] };
let pedidos: { proveedor: string; cuerpo: Record<string, unknown> }[] = [];

const OPINION_OK = { veredicto: "no_paga", probabilidad: 0.62, confianza: "media", factores: ["cuenta", "plazo", "monto"], explicacion: "Riesgo moderado por plazo largo." };
const okOpenRouter = (contenido: unknown): Respuesta => ({ status: 200, cuerpo: { model: "google/gemma-4-31b-it:free", choices: [{ message: { content: typeof contenido === "string" ? contenido : JSON.stringify(contenido) } }] } });
const okGemini = (contenido: unknown): Respuesta => ({ status: 200, cuerpo: { candidates: [{ content: { parts: [{ text: JSON.stringify(contenido) }] } }] } });

function base(opiniones: OpinionIA[] = [], bitacora: Database["bitacora"] = []): Database {
  return { clientes: [], billeteras: [], movimientos: [], solicitudes: [], prestamos: [], cuotas: [], recordatorios: [],
    notificaciones: [], opiniones_ia: opiniones, corridas_generador: [], kpi_diario: [], bitacora, perfiles: [], productos: [],
    modelos: [], estado_sistema: [], usuarios_locales: [] } as unknown as Database;
}

async function cargar(db: Database = base()) {
  vi.resetModules();
  const store = await import("@/lib/db/store");
  const mutar = vi.spyOn(store, "mutarBase").mockImplementation(async (fn) => fn(db) as never);
  vi.spyOn(store, "leerBase").mockResolvedValue(db);
  const servicio = await import("@/lib/llm/servicio");
  const cupo = await import("@/lib/llm/cupo");
  const config = await import("@/lib/config");
  return { servicio, cupo, mutar, hoy: config.hoyLima(), db };
}

const ENTRADA = { entidadId: "sol-1", entidadTipo: "solicitud" as const, resumen: "Código CLI-000001, 35 años", bandaML: "Alto" as const, probML: 0.62 };

beforeEach(() => {
  guion = { openrouter: [], gemini: [] };
  pedidos = [];
  process.env.OPENROUTER_API_KEY = "clave-falsa";
  process.env.GEMINI_API_KEY = "clave-falsa";
  delete process.env.LLM_MODO_DOBLE;
  vi.stubGlobal("fetch", vi.fn((url: string, init: { body: string; signal: AbortSignal }) => {
    const proveedor = url.includes("openrouter") ? "openrouter" : "gemini";
    pedidos.push({ proveedor, cuerpo: JSON.parse(init.body) });
    const r = guion[proveedor].shift() ?? { status: 500 };
    if (r.colgar) {
      return new Promise((_ok, falla) => init.signal.addEventListener("abort", () => falla(new Error("abortado"))));
    }
    return Promise.resolve(new Response(JSON.stringify(r.cuerpo ?? {}), { status: r.status }));
  }));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.OPENROUTER_API_KEY;
  delete process.env.GEMINI_API_KEY;
});

describe("IA generativa · fallos simulados (A6)", () => {
  it("sin claves: aviso «IA generativa no disponible» y ningún pedido", async () => {
    delete process.env.OPENROUTER_API_KEY;
    delete process.env.GEMINI_API_KEY;
    const { servicio, cupo, db } = await cargar();
    const r = await servicio.segundaOpinion(ENTRADA, cupo.contextoLLM(db));
    expect(r.disponible).toBe(false);
    expect(r.mensaje).toMatch(/IA generativa no disponible \(sin claves en este servidor/);
    expect((await servicio.resumenCartera("x", cupo.contextoLLM(db))).texto).toMatch(/no disponible \(sin claves\)/);
    expect(pedidos).toHaveLength(0);
  });

  it("clave inválida en OpenRouter (401): no reintenta y responde Gemini", async () => {
    guion.openrouter = [{ status: 401 }];
    guion.gemini = [okGemini(OPINION_OK)];
    const { servicio, cupo, db } = await cargar();
    const ctx = cupo.contextoLLM(db);
    const r = await servicio.segundaOpinion(ENTRADA, ctx);
    expect(r.disponible).toBe(true);
    expect(r.opiniones.map((o) => o.proveedor)).toEqual(["gemini"]);
    expect(r.opiniones[0].coincide_con_ml).toBe(true); // no_paga con banda Alto
    expect(ctx.registro).toEqual([{ proveedor: "openrouter", ok: false, status: 401 }, { proveedor: "gemini", ok: true }]);
  });

  it("cupo agotado (429): reintenta una vez y pasa a Gemini", async () => {
    guion.openrouter = [{ status: 429 }, { status: 429 }];
    guion.gemini = [okGemini(OPINION_OK)];
    const { servicio, cupo, db } = await cargar();
    const ctx = cupo.contextoLLM(db);
    const r = await servicio.segundaOpinion(ENTRADA, ctx);
    expect(r.opiniones[0].proveedor).toBe("gemini");
    expect(ctx.registro.filter((l) => l.proveedor === "openrouter")).toHaveLength(2);
  });

  it("tiempo agotado (12 s × 2 intentos) en ambos: aviso y el ML no se toca", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    guion.openrouter = [{ status: 0, colgar: true }, { status: 0, colgar: true }];
    guion.gemini = [{ status: 0, colgar: true }, { status: 0, colgar: true }];
    const { servicio, cupo, db } = await cargar();
    const promesa = servicio.resumenCartera("Mora 4 %", cupo.contextoLLM(db));
    await vi.advanceTimersByTimeAsync(4 * 12_000 + 100);
    const r = await promesa;
    expect(r.disponible).toBe(false);
    expect(r.texto).toMatch(/no disponible/);
  });

  it("respuesta que no es JSON o fuera del esquema: se descarta y se usa el respaldo", async () => {
    guion.openrouter = [okOpenRouter("Claro, el cliente pagará sin problemas.")];
    guion.gemini = [okGemini({ veredicto: "aprobar", probabilidad: 2 })];
    const { servicio, cupo, db, mutar } = await cargar();
    const r = await servicio.segundaOpinion(ENTRADA, cupo.contextoLLM(db));
    expect(r.disponible).toBe(false);
    expect(r.mensaje).toMatch(/no disponible en este momento/);
    expect(mutar).not.toHaveBeenCalled(); // no se guarda una opinión inválida
  });

  it("A12 (H-96): pide la probabilidad de NO pago y corrige la que contradice el veredicto", async () => {
    // Caso real en producción (2026-12-01): Gemini respondió «paga» con 0,972 (probabilidad de pagar).
    guion.openrouter = [{ status: 429 }, { status: 429 }];
    guion.gemini = [okGemini({ ...OPINION_OK, veredicto: "paga", probabilidad: 0.972 })];
    const { servicio, cupo, db } = await cargar();
    const r = await servicio.segundaOpinion({ ...ENTRADA, bandaML: "Bajo", probML: 0.028 }, cupo.contextoLLM(db));
    expect(r.opiniones[0].prob).toBe(0.028);
    expect(r.opiniones[0].coincide_con_ml).toBe(true);
    const texto = JSON.stringify(pedidos.at(-1)!.cuerpo);
    expect(texto).toMatch(/probabilidad de NO pago/);
    expect(servicio.probabilidadNoPago("no_paga", 0.62)).toBe(0.62); // coherente: no se toca
    expect(servicio.probabilidadNoPago("paga", 0.1)).toBe(0.1);
    expect(servicio.probabilidadNoPago("no_paga", 0.2)).toBe(0.8); // contradice: se invierte
  });

  it("pide JSON a los dos proveedores y usa los modelos vigentes", async () => {
    guion.openrouter = [okOpenRouter(OPINION_OK)];
    const { servicio, cupo, db } = await cargar();
    const r = await servicio.segundaOpinion(ENTRADA, cupo.contextoLLM(db));
    expect(r.opiniones[0].modelo).toBe("google/gemma-4-31b-it:free");
    const cuerpo = pedidos[0].cuerpo;
    expect(cuerpo.models).toEqual(["google/gemma-4-31b-it:free", "google/gemma-4-26b-a4b-it:free"]);
    expect(cuerpo.response_format).toEqual({ type: "json_object" });
  });
});

describe("IA generativa · caché, cupo y modo demo (A6)", () => {
  it("A12 (H-96): una opinión ya guardada con la probabilidad invertida se muestra corregida", async () => {
    const { hoyLima } = await import("@/lib/config");
    const guardada = { id: "op-vieja", entidad_id: ENTRADA.entidadId, entidad_tipo: "solicitud", proveedor: "gemini", modelo: "gemini-3.5-flash-lite",
      veredicto: "paga", prob: 0.972, confianza: "alta", factores: ["a", "b", "c"], explicacion: "x", coincide_con_ml: true,
      latencia_ms: 1, fecha: hoyLima(), created_at: new Date().toISOString() } as OpinionIA;
    const { servicio, cupo, db } = await cargar(base([guardada]));
    const r = await servicio.segundaOpinion(ENTRADA, cupo.contextoLLM(db));
    expect(r.mensaje).toMatch(/caché/);
    expect(r.opiniones[0].prob).toBe(0.028);
    expect(pedidos).toHaveLength(0);
  });

  it("la misma opinión no se vuelve a pedir el mismo día", async () => {
    guion.openrouter = [okOpenRouter(OPINION_OK)];
    const { servicio, cupo, db } = await cargar();
    await servicio.segundaOpinion(ENTRADA, cupo.contextoLLM(db));
    expect(db.opiniones_ia).toHaveLength(1);
    const segunda = await servicio.segundaOpinion(ENTRADA, cupo.contextoLLM(db));
    expect(segunda.mensaje).toMatch(/caché/);
    expect(pedidos).toHaveLength(1);
  });

  it("el contador de cupo deja de llamar a un proveedor agotado y usa el respaldo", async () => {
    const { cupo, hoy } = await cargar();
    const llamadas = Array.from({ length: 50 }, (_, i) => ({ id: `b${i}`, usuario_id: "u", accion: "llamada_llm", entidad: "openrouter",
      detalle: "chat · ok", fecha: `${hoy}T15:00:00.000Z`, created_at: "" }));
    const ctx = cupo.contextoLLM(base([], llamadas));
    expect(ctx.proveedores).toEqual(["gemini"]);
    expect(ctx.agotados).toEqual(["openrouter"]);
    expect(cupo.usoLLMHoy(base([], llamadas)).openrouter).toEqual({ usadas: 50, limite: 50 });
  });

  it("modo demo: sin claves, muestra la última opinión válida guardada con su fecha", async () => {
    delete process.env.OPENROUTER_API_KEY;
    delete process.env.GEMINI_API_KEY;
    const guardada = { id: "o1", entidad_id: "sol-1", entidad_tipo: "solicitud", proveedor: "gemini", modelo: "gemini-3.5-flash-lite",
      veredicto: "no_paga", prob: 0.6, confianza: "media", factores: ["a", "b", "c"], explicacion: "x", coincide_con_ml: true,
      latencia_ms: 900, fecha: "2026-11-28", created_at: "" } as OpinionIA;
    const error = { ...guardada, id: "o2", fecha: "2026-11-29", veredicto: "na", error: "Proveedor 429", coincide_con_ml: null } as OpinionIA;
    const { servicio, cupo } = await cargar(base([guardada, error]));
    const r = await servicio.segundaOpinion(ENTRADA, cupo.contextoLLM(base([guardada, error])));
    expect(r.disponible).toBe(true);
    expect(r.opiniones.map((o) => o.id)).toEqual(["o1"]);
    expect(r.mensaje).toMatch(/Opinión guardada el 2026-11-28 \(modo demo/);
  });
});
