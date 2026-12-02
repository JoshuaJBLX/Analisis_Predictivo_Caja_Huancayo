/** Auditoría A10 · Preparación del despliegue en Vercel (plan A10.1–A10.5).
 *  Comprueba sin red: variables de entorno documentadas y sin secretos con prefijo público,
 *  región gru1 (junto a Supabase sa-east-1), tarea diaria protegida, topes de duración del plan
 *  Hobby (300 s), descarga del ZIP por partes (tope de 4,5 MB) y «hoy» en Lima con servidor UTC. */
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fechaLimaDe, hoyLima } from "@/lib/config";
import { respuestaDescarga } from "@/lib/export/respuesta";

const raiz = process.cwd();
const leer = (f: string) => fs.readFileSync(path.join(raiz, f), "utf8");
function archivos(dir: string, ext: RegExp): string[] {
  return fs.readdirSync(path.join(raiz, dir), { withFileTypes: true }).flatMap((e) => {
    const ruta = path.join(dir, e.name);
    return e.isDirectory() ? archivos(ruta, ext) : ext.test(ruta) ? [ruta] : [];
  });
}
const CODIGO = [...archivos("app", /\.tsx?$/), ...archivos("lib", /\.tsx?$/), ...archivos("components", /\.tsx?$/), "next.config.ts"];
const RUTAS = archivos("app/api", /route\.ts$/);
const usadas = new Set(CODIGO.flatMap((f) => [...leer(f).matchAll(/process\.env\.([A-Z0-9_]+)/g)].map((m) => m[1])));
const ejemplo = leer(".env.example");
const documentadas = new Set([...ejemplo.matchAll(/^([A-Z0-9_]+)=/gm)].map((m) => m[1]));

describe("A10 · variables de entorno", () => {
  it("toda variable que lee el código está en .env.example (y viceversa)", () => {
    const propias = [...usadas].filter((v) => !["NODE_ENV", "VERCEL"].includes(v));
    for (const v of propias) expect(documentadas.has(v), `${v} falta en .env.example`).toBe(true);
    for (const v of documentadas) expect(usadas.has(v), `${v} está documentada pero el código no la usa`).toBe(true);
  });

  it("solo la URL, la clave publicable y la URL del sitio llevan prefijo público", () => {
    const publicas = [...usadas, ...documentadas].filter((v) => v.startsWith("NEXT_PUBLIC_"));
    expect([...new Set(publicas)].sort()).toEqual(["NEXT_PUBLIC_APP_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_URL"]);
  });

  it(".env.example no trae ningún secreto", () => {
    for (const v of ["SUPABASE_SERVICE_ROLE_KEY", "AUTH_SECRET", "DEMO_PASSWORD", "OPENROUTER_API_KEY", "GEMINI_API_KEY", "CRON_SECRET", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_URL"]) {
      expect(new RegExp(`^${v}=\\s*$`, "m").test(ejemplo), `${v} debe estar vacía`).toBe(true);
    }
    // Los comentarios nombran los prefijos («sb_secret_...»); una clave real trae caracteres después.
    expect(ejemplo).not.toMatch(/sb_(?:secret|publishable)_[A-Za-z0-9_-]{8,}|sk-or-v1-[0-9a-f]{8,}|AIza[0-9A-Za-z_-]{20}/);
  });
});

describe("A10 · configuración de Vercel", () => {
  const vercel = JSON.parse(leer("vercel.json")) as { regions: string[]; crons: { path: string; schedule: string }[] };

  it("las funciones corren en São Paulo (gru1 = AWS sa-east-1), junto a Supabase; una sola región (Hobby)", () => {
    expect(vercel.regions).toEqual(["gru1"]);
  });

  it("la tarea diaria apunta a una ruta GET existente y corre una vez al día (límite Hobby)", () => {
    expect(vercel.crons).toHaveLength(1);
    const [cron] = vercel.crons;
    expect(cron.path).toBe("/api/sistema/cron");
    expect(leer("app/api/sistema/cron/route.ts")).toMatch(/export async function GET/);
    const [minuto, hora, ...resto] = cron.schedule.split(" ");
    expect(resto).toEqual(["*", "*", "*"]);
    expect(Number(minuto)).toBeGreaterThanOrEqual(0);
    // 05:xx UTC = 00:xx en Lima: la tarea empieza el día nuevo de Lima.
    expect(fechaLimaDe(`2026-12-02T${hora.padStart(2, "0")}:${minuto.padStart(2, "0")}:00Z`)).toBe("2026-12-02");
  });

  it("ninguna ruta pide más de 300 s y las pesadas lo declaran; el bloqueo y los presupuestos caben", () => {
    for (const f of RUTAS) {
      const m = /export const maxDuration = (\d+)/.exec(leer(f));
      if (m) expect(Number(m[1]), f).toBeLessThanOrEqual(300);
    }
    for (const f of ["admin/generar", "admin/modelo/reentrenar", "admin/exportar", "sistema/puesta-al-dia", "sistema/cron"]) {
      expect(leer(`app/api/${f}/route.ts`), f).toMatch(/export const maxDuration = 300;/);
    }
    const bloqueo = Number(/const SEGUNDOS_BLOQUEO = (\d+)/.exec(leer("lib/db/store.ts"))![1]);
    expect(bloqueo).toBeLessThan(300);
    const presupuesto = Number(/const PRESUPUESTO_MS = ([\d_]+)/.exec(leer("app/api/sistema/cron/route.ts"))![1].replaceAll("_", ""));
    expect(presupuesto).toBeLessThan(300_000);
  });
});

describe("A10 · tarea diaria protegida (/api/sistema/cron)", () => {
  afterEach(() => { delete process.env.CRON_SECRET; });

  it("solo acepta «Bearer <CRON_SECRET>» exacto", async () => {
    const { cronAutorizado } = await import("@/app/api/sistema/cron/route");
    const secreto = "0123456789abcdef0123456789abcdef";
    expect(cronAutorizado(`Bearer ${secreto}`, secreto)).toBe(true);
    expect(cronAutorizado(`Bearer ${secreto}x`, secreto)).toBe(false);
    expect(cronAutorizado(secreto, secreto)).toBe(false);
    expect(cronAutorizado(null, secreto)).toBe(false);
    expect(cronAutorizado("Bearer corto", "corto")).toBe(false); // secretos de menos de 16 caracteres no valen
    expect(cronAutorizado("Bearer ", undefined)).toBe(false);
  });

  it("sin CRON_SECRET responde 503; con secreto equivocado, 401; con el correcto, ejecuta", async () => {
    const { GET } = await import("@/app/api/sistema/cron/route");
    const pedir = (auth?: string) => GET(new Request("http://localhost/api/sistema/cron", { headers: auth ? { authorization: auth } : {} }));
    expect((await pedir("Bearer algo")).status).toBe(503);
    process.env.CRON_SECRET = "secreto-de-prueba-1234567890";
    expect((await pedir("Bearer otro-secreto-de-prueba-123")).status).toBe(401);
    expect((await pedir()).status).toBe(401);
    const ok = await pedir("Bearer secreto-de-prueba-1234567890");
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ alDia: true, lotes: 0 }); // base vacía del modo local: nada que avanzar
  });
});

describe("A10 · descarga del ZIP por partes (H-89)", () => {
  it("entrega los mismos bytes en trozos, sin Content-Length y con nombre seguro", async () => {
    const datos = new Uint8Array(700 * 1024).map((_, i) => i % 251);
    const r = respuestaDescarga(datos, "powerbi export\"2026.zip");
    expect(r.headers.get("content-length")).toBeNull();
    expect(r.headers.get("content-disposition")).toBe('attachment; filename="powerbi_export_2026.zip"');
    const lector = r.body!.getReader();
    const trozos: Uint8Array[] = [];
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      trozos.push(value);
    }
    expect(trozos.length).toBe(3); // 256 + 256 + 188 KB
    expect(Buffer.concat(trozos).equals(Buffer.from(datos))).toBe(true);
    expect(leer("app/api/admin/exportar/route.ts")).toMatch(/respuestaDescarga\(/);
  });
});

describe("A10 · «hoy» en Lima aunque el servidor de Vercel esté en UTC", () => {
  afterEach(() => { vi.useRealTimers(); });

  it("a las 22:30 de Lima (03:30 UTC del día siguiente) todavía es el mismo día", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T03:30:00Z"));
    expect(hoyLima()).toBe("2026-12-01");
    vi.setSystemTime(new Date("2026-12-02T05:00:00Z")); // 00:00 en Lima
    expect(hoyLima()).toBe("2026-12-02");
  });
});
