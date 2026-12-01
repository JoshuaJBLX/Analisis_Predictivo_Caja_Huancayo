import type { ProveedorIA } from "@/lib/types";

export class ProveedorNoDisponible extends Error {
  constructor(mensaje: string) { super(mensaje); this.name = "ProveedorNoDisponible"; }
}

/** Error transportable: solo 429/5xx y fallos de red se reintentan. */
export class ProveedorError extends Error {
  constructor(mensaje: string, readonly status = 0) {
    super(mensaje);
    this.name = "ProveedorError";
  }
  get reintentable(): boolean {
    return this.status === 0 || this.status === 429 || this.status >= 500;
  }
}

interface Mensaje { role: "system" | "user"; content: string }

/** Cada pedido HTTP real a un proveedor (para el contador de cupo; auditoría A6, H-10). */
export interface Llamada { proveedor: ProveedorIA; ok: boolean; status?: number }

const TIMEOUT_MS = 12_000;

/** Auditoría A6 (2026-11-30): los modelos por defecto anteriores ya no existen
 *  (`deepseek/deepseek-r1-0528:free` salió del catálogo de OpenRouter y `gemini-2.0-flash` se apagó
 *  el 1-jun-2026). Se verificó en https://openrouter.ai/api/v1/models y en la página de
 *  deprecaciones de Gemini. OpenRouter acepta varios modelos separados por coma: si el primero
 *  falla, prueba el siguiente (parámetro `models`). */
export const MODELO_OPENROUTER_POR_DEFECTO = "google/gemma-4-31b-it:free,google/gemma-4-26b-a4b-it:free";
export const MODELO_GEMINI_POR_DEFECTO = "gemini-3.5-flash-lite";

export function modelosOpenRouter(): string[] {
  return (process.env.OPENROUTER_MODEL || MODELO_OPENROUTER_POR_DEFECTO).split(",").map((m) => m.trim()).filter(Boolean);
}

export function modeloGemini(): string {
  return process.env.GEMINI_MODEL || MODELO_GEMINI_POR_DEFECTO;
}

async function conTimeout<T>(promesa: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const control = new AbortController();
  const temporizador = setTimeout(() => control.abort(new Error("Tiempo de espera agotado")), TIMEOUT_MS);
  try {
    return await promesa(control.signal);
  } catch (error) {
    if (control.signal.aborted) throw new ProveedorError("Tiempo de espera agotado", 408);
    throw error;
  } finally {
    clearTimeout(temporizador);
  }
}

async function responder(url: string, body: unknown, headers: Record<string, string>, signal: AbortSignal): Promise<Response> {
  let respuesta: Response;
  try {
    respuesta = await fetch(url, { method: "POST", headers, body: JSON.stringify(body), signal });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new ProveedorError(error instanceof Error ? error.message : "Error de red", 0);
  }
  if (!respuesta.ok) throw new ProveedorError(`Proveedor ${respuesta.status}`, respuesta.status);
  return respuesta;
}

async function abrirRouter(mensajes: Mensaje[], signal: AbortSignal): Promise<{ texto: string; modelo: string }> {
  const clave = process.env.OPENROUTER_API_KEY;
  if (!clave) throw new ProveedorNoDisponible("OpenRouter sin clave");
  const modelos = modelosOpenRouter();
  const respuesta = await responder(
    "https://openrouter.ai/api/v1/chat/completions",
    {
      ...(modelos.length > 1 ? { models: modelos } : { model: modelos[0] }),
      messages: mensajes, temperature: 0.2, max_tokens: 700,
      // Pide JSON directamente; si un modelo no lo admite, OpenRouter lo ignora.
      response_format: { type: "json_object" },
    },
    {
      "Content-Type": "application/json",
      Authorization: `Bearer ${clave}`,
      "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
      "X-Title": "RiesgoScore Huancayo (prototipo académico)",
    },
    signal,
  );
  const datos = await respuesta.json() as { model?: string; choices?: { message?: { content?: string } }[] };
  const texto = datos.choices?.[0]?.message?.content;
  if (!texto) throw new ProveedorNoDisponible("OpenRouter devolvió una respuesta vacía");
  return { texto, modelo: datos.model ?? modelos[0] };
}

async function gemini(mensajes: Mensaje[], signal: AbortSignal): Promise<{ texto: string; modelo: string }> {
  const clave = process.env.GEMINI_API_KEY;
  if (!clave) throw new ProveedorNoDisponible("Gemini sin clave");
  const modelo = modeloGemini();
  const system = mensajes.find((m) => m.role === "system")?.content ?? "";
  const contenido = mensajes.filter((m) => m.role === "user").map((m) => m.content).join("\n\n");
  // La clave viaja en header: nunca en la URL (que podría quedar en logs o caché).
  const respuesta = await responder(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`,
    {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: contenido }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 700, responseMimeType: "application/json" },
    },
    { "Content-Type": "application/json", "x-goog-api-key": clave },
    signal,
  );
  const datos = await respuesta.json() as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const texto = datos.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("");
  if (!texto) throw new ProveedorNoDisponible("Gemini devolvió una respuesta vacía");
  return { texto, modelo };
}

export async function consultarProveedor(
  proveedor: ProveedorIA, mensajes: Mensaje[], registro?: Llamada[],
): Promise<{ texto: string; latencia: number; modelo: string }> {
  const inicio = Date.now();
  const fn = proveedor === "openrouter" ? abrirRouter : gemini;
  let ultimoError: unknown;
  for (let intento = 0; intento < 2; intento++) {
    try {
      const { texto, modelo } = await conTimeout((signal) => fn(mensajes, signal));
      registro?.push({ proveedor, ok: true });
      return { texto, latencia: Date.now() - inicio, modelo };
    } catch (error) {
      ultimoError = error;
      if (error instanceof ProveedorNoDisponible && /sin clave/.test(error.message)) break; // no hubo pedido
      registro?.push({ proveedor, ok: false, status: error instanceof ProveedorError ? error.status : undefined });
      if (error instanceof ProveedorError && !error.reintentable) break;
      if (error instanceof ProveedorNoDisponible) break;
    }
  }
  throw ultimoError instanceof Error ? ultimoError : new ProveedorNoDisponible("Error desconocido del proveedor");
}

/** Proveedores con clave configurada, en orden de preferencia (OpenRouter → Gemini). */
export function proveedoresDisponibles(): ProveedorIA[] {
  const lista: ProveedorIA[] = [];
  if (process.env.OPENROUTER_API_KEY) lista.push("openrouter");
  if (process.env.GEMINI_API_KEY) lista.push("gemini");
  return lista;
}

export function extraerJSON(texto: string): unknown {
  const limpio = texto.replace(/```json/gi, "").replace(/```/g, "").trim();
  const inicio = limpio.indexOf("{");
  const fin = limpio.lastIndexOf("}");
  if (inicio < 0 || fin < inicio) throw new Error("La IA no devolvió JSON");
  return JSON.parse(limpio.slice(inicio, fin + 1));
}
