/** Auditoría A9 (H-86) · Con una instancia del servidor recién encendida, el diseño de cada rol,
 *  la página y la puesta al día piden la base al mismo tiempo. Antes cada uno descargaba TODAS
 *  las tablas de Supabase por su cuenta; ahora comparten una sola descarga.
 *  Se usa un Supabase FALSO (se reemplaza `fetch`): la prueba no toca la red ni la base real. */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const ENTORNO = ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY"] as const;
const previo: Record<string, string | undefined> = {};
const llamadas: string[] = [];
let version = 7;

const CLIENTES = [1, 2, 3].map((n) => ({ id: `c${n}`, orden_fila: n, codigo: `CLI-00000${n}`, nombres: "Ana", apellidos: "Paz" }));

async function supabaseFalso(entrada: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(typeof entrada === "string" ? entrada : entrada instanceof URL ? entrada.href : entrada.url);
  const metodo = (init?.method ?? (entrada instanceof Request ? entrada.method : "GET")).toUpperCase();
  const tabla = url.pathname.split("/").pop() ?? "";
  llamadas.push(`${metodo} ${tabla}`);
  await new Promise((r) => setTimeout(r, 15)); // latencia: las lecturas se solapan como en la nube
  const json = { "content-type": "application/json" };
  if (tabla === "control_concurrencia") return new Response(JSON.stringify({ version }), { status: 200, headers: json });
  const filas = tabla === "clientes" ? CLIENTES : [];
  if (metodo === "HEAD") return new Response(null, { status: 200, headers: { "content-range": `*/${filas.length}` } });
  return new Response(JSON.stringify(filas), { status: 200, headers: { ...json, "content-range": `0-${Math.max(0, filas.length - 1)}/*` } });
}

let store: typeof import("@/lib/db/store");

beforeAll(async () => {
  for (const k of ENTORNO) previo[k] = process.env[k];
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://supabase.prueba.local";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "clave-secreta-falsa";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "clave-publica-falsa";
  vi.stubGlobal("fetch", supabaseFalso);
  vi.resetModules();
  store = await import("@/lib/db/store");
});

afterAll(() => {
  vi.unstubAllGlobals();
  for (const k of ENTORNO) {
    if (previo[k] === undefined) delete process.env[k];
    else process.env[k] = previo[k];
  }
  vi.resetModules();
});

const cuenta = (patron: string) => llamadas.filter((l) => l === patron).length;

describe("A9 · lecturas simultáneas de Supabase (H-86)", () => {
  it("tres lecturas a la vez con la base fría hacen UNA sola descarga de cada tabla", async () => {
    expect(store.modoSupabase).toBe(true);
    store.invalidarCache();
    llamadas.length = 0;
    const [a, b, c] = await Promise.all([store.leerBase(), store.leerBase(), store.leerBase()]);
    expect(a.clientes.map((x) => x.codigo)).toEqual(["CLI-000001", "CLI-000002", "CLI-000003"]);
    expect(b).toBe(a);
    expect(c).toBe(a);
    expect(cuenta("HEAD clientes")).toBe(1); // antes: 3 (una por lectura)
    expect(cuenta("GET clientes")).toBe(1);
    expect(cuenta("HEAD cuotas")).toBe(1);
  });

  it("si la versión no cambió, la siguiente lectura usa la copia en memoria", async () => {
    llamadas.length = 0;
    await new Promise((r) => setTimeout(r, 1_600)); // vence la verificación de versión (1,5 s)
    await store.leerBase();
    expect(cuenta("HEAD clientes")).toBe(0);
    expect(cuenta("GET control_concurrencia")).toBe(1);
  });

  it("si otra instancia guardó cambios (versión nueva), se vuelve a descargar una sola vez", async () => {
    version = 8;
    llamadas.length = 0;
    await new Promise((r) => setTimeout(r, 1_600));
    await Promise.all([store.leerBase(), store.leerBase()]);
    expect(cuenta("HEAD clientes")).toBe(1);
  });
});
