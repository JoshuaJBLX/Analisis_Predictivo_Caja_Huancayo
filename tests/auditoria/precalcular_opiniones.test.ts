/** Auditoría A6 (plan A6.6) · Modo demo: deja GUARDADAS las opiniones de la IA para las
 *  solicitudes que se mostrarán en la sustentación, en la base configurada (Supabase). Gasta cupo.
 *    $env:RS_PRECALCULAR_OPINIONES = "1"; npx vitest run tests/auditoria/precalcular_opiniones.test.ts
 *  Opcional: $env:RS_N_OPINIONES = "12". Usa las mismas funciones que la pantalla del analista.
 *  Después, aunque no haya cupo o clave, la app muestra la última opinión guardada con su fecha. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

const activa = process.env.RS_PRECALCULAR_OPINIONES === "1";

function cargarEnv(archivo: string): void {
  const ruta = path.join(process.cwd(), archivo);
  if (!fs.existsSync(ruta)) return;
  for (const linea of fs.readFileSync(ruta, "utf8").split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(linea.trim());
    if (m && m[2]) process.env[m[1]] = m[2];
  }
}

describe.skipIf(!activa)("precálculo de opiniones para la sustentación", () => {
  it("guarda opiniones válidas de las solicitudes de la demo", async () => {
    cargarEnv(".env.local");
    delete process.env.VERCEL;
    vi.resetModules();
    const store = await import("@/lib/db/store");
    const { contextoLLM, guardarUsoLLM } = await import("@/lib/llm/cupo");
    const { entradaOpinion } = await import("@/lib/llm/entrada");
    const { segundaOpinion } = await import("@/lib/llm/servicio");
    const db = await store.leerBase();
    const demo = db.perfiles.find((p) => p.email === "cliente@demo.local")?.cliente_id;
    const n = Number(process.env.RS_N_OPINIONES ?? 12);
    // Las del cliente demo, las pendientes más recientes y luego las más recientes de cada banda.
    const ordenadas = [...db.solicitudes].sort((a, b) => b.created_at.localeCompare(a.created_at));
    const candidatas = [
      ...ordenadas.filter((s) => s.cliente_id === demo),
      ...ordenadas.filter((s) => s.estado === "pendiente"),
      ...(["Alto", "Medio", "Bajo"] as const).flatMap((b) => ordenadas.filter((s) => s.banda === b).slice(0, 3)),
    ];
    const elegidas = new Map<string, (typeof ordenadas)[number]>();
    for (const s of candidatas) {
      if (elegidas.size >= n) break;
      elegidas.set(s.id, s);
    }
    let validas = 0;
    for (const s of elegidas.values()) {
      const ctx = contextoLLM(await store.leerBase());
      expect(ctx.proveedores.length, "sin proveedor con clave y cupo hoy").toBeGreaterThan(0);
      const r = await segundaOpinion(entradaOpinion(db, s.id, "solicitud")!, ctx);
      await guardarUsoLLM("precalculo", "opinion", ctx);
      if (r.disponible) validas++;
      process.stdout.write(`\n[A6] ${s.id.slice(0, 8)} · banda ${s.banda} · ${r.mensaje}`);
    }
    process.stdout.write(`\n[A6] opiniones válidas: ${validas} de ${elegidas.size}\n`);
    expect(validas).toBeGreaterThan(0);
  }, 600_000);
});
