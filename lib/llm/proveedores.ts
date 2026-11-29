import type { ProveedorIA } from "@/lib/types";

export class ProveedorNoDisponible extends Error {
  constructor(mensaje: string) { super(mensaje); this.name = "ProveedorNoDisponible"; }
}

interface Mensaje { role: "system" | "user"; content: string }

async function conTimeout<T>(promesa: Promise<T>, ms: number): Promise<T> {
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promesa,
      new Promise<T>((_, rechazar) => { temporizador = setTimeout(() => rechazar(new Error("Tiempo de espera agotado")), ms); }),
    ]);
  } finally {
    if (temporizador) clearTimeout(temporizador);
  }
}

async function abrirRouter(mensajes: Mensaje[]): Promise<string> {
  const clave = process.env.OPENROUTER_API_KEY;
  const modelo = process.env.OPENROUTER_MODEL ?? "deepseek/deepseek-r1-0528:free";
  if (!clave) throw new ProveedorNoDisponible("OpenRouter sin clave");
  const respuesta = await conTimeout(fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${clave}`,
      "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
      "X-Title": "RiesgoScore Huancayo (prototipo académico)",
    },
    body: JSON.stringify({ model: modelo, messages: mensajes, temperature: 0.2, max_tokens: 700 }),
  }), 12000);
  if (!respuesta.ok) throw new ProveedorNoDisponible(`OpenRouter ${respuesta.status}`);
  const datos = await respuesta.json() as { choices?: { message?: { content?: string } }[] };
  const texto = datos.choices?.[0]?.message?.content;
  if (!texto) throw new ProveedorNoDisponible("OpenRouter devolvió una respuesta vacía");
  return texto;
}

async function gemini(mensajes: Mensaje[]): Promise<string> {
  const clave = process.env.GEMINI_API_KEY;
  const modelo = process.env.GEMINI_MODEL ?? "gemini-2.0-flash";
  if (!clave) throw new ProveedorNoDisponible("Gemini sin clave");
  const system = mensajes.find((m) => m.role === "system")?.content ?? "";
  const contenido = mensajes.filter((m) => m.role === "user").map((m) => m.content).join("\n\n");
  const respuesta = await conTimeout(fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent?key=${encodeURIComponent(clave)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: contenido }] }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 700 },
      }),
    },
  ), 12000);
  if (!respuesta.ok) throw new ProveedorNoDisponible(`Gemini ${respuesta.status}`);
  const datos = await respuesta.json() as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const texto = datos.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("");
  if (!texto) throw new ProveedorNoDisponible("Gemini devolvió una respuesta vacía");
  return texto;
}

export async function consultarProveedor(
  proveedor: ProveedorIA, mensajes: Mensaje[],
): Promise<{ texto: string; latencia: number; modelo: string }> {
  const inicio = Date.now();
  const fn = proveedor === "openrouter" ? abrirRouter : gemini;
  let ultimoError: unknown;
  for (let intento = 0; intento < 2; intento++) {
    try {
      const texto = await fn(mensajes);
      return {
        texto,
        latencia: Date.now() - inicio,
        modelo: proveedor === "openrouter"
          ? (process.env.OPENROUTER_MODEL ?? "deepseek/deepseek-r1-0528:free")
          : (process.env.GEMINI_MODEL ?? "gemini-2.0-flash"),
      };
    } catch (error) { ultimoError = error; }
  }
  throw ultimoError instanceof Error ? ultimoError : new ProveedorNoDisponible("Error desconocido del proveedor");
}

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
