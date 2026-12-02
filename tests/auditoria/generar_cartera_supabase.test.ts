/** Genera la cartera inicial en el Supabase configurado (auditoría A1 / pre-despliegue A10).
 *
 *  NO corre con `npm test`. Para ejecutarla:
 *    $env:RS_GENERAR_SUPABASE = "1"; npx vitest run tests/auditoria/generar_cartera_supabase.test.ts
 *  Opcional: $env:RS_N_CLIENTES = "300"; $env:RS_SEMILLA = "40129"
 *
 *  Seguridad: SOLO genera si la base no tiene clientes (no duplica ni mezcla carteras).
 *  Para empezar de cero, primero ejecutar a mano supabase/scripts/reiniciar_cartera.sql. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

const activa = process.env.RS_GENERAR_SUPABASE === "1";

function cargarEnv(archivo: string): void {
  const ruta = path.join(process.cwd(), archivo);
  if (!fs.existsSync(ruta)) return;
  for (const linea of fs.readFileSync(ruta, "utf8").split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(linea.trim());
    if (m && m[2]) process.env[m[1]] = m[2];
  }
}

describe.skipIf(!activa)("cartera inicial en Supabase", () => {
  it("genera la cartera si la base está vacía", async () => {
    cargarEnv(".env.local");
    delete process.env.VERCEL;
    vi.resetModules();
    const store = await import("@/lib/db/store");
    expect(store.modoSupabase, "faltan las variables de Supabase en .env.local").toBe(true);
    await store.asegurarInicializado();
    const antes = await store.leerBase();
    expect(antes.clientes.length, "la base ya tiene clientes: ejecuta antes supabase/scripts/reiniciar_cartera.sql").toBe(0);
    const admin = antes.perfiles.find((p) => p.email === "admin@demo.local");
    const cartera = await import("@/lib/generador/cartera");
    const corrida = await cartera.generarCorrida({
      n_clientes: Number(process.env.RS_N_CLIENTES ?? 300),
      semilla: Number(process.env.RS_SEMILLA ?? 40129),
      admin_id: admin?.user_id ?? "auditoria",
    });
    const despues = await store.leerBase();
    const kpi = despues.kpi_diario[despues.kpi_diario.length - 1];
    console.log(JSON.stringify({
      corrida: corrida.id, conteos: corrida.conteos, duracion_ms: corrida.duracion_ms,
      mora_hoy_pct: Math.round(kpi.mora_simulada * 100) / 100, fecha_kpi: kpi.fecha,
      cliente_demo_vinculado: Boolean(despues.perfiles.find((p) => p.email === "cliente@demo.local")?.cliente_id),
    }));
    expect(despues.clientes.length).toBe(corrida.n_clientes);
  }, 600_000);
});
