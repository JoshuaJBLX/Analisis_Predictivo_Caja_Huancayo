/** Auditoría A9 (plan A9.3) · Medición de rendimiento con la base poblada. SOLO LECTURA.
 *    Supabase real:   $env:RS_PRUEBA_SUPABASE = "1"; npx vitest run tests/auditoria/rendimiento.test.ts
 *    Archivo local:   $env:RS_BASE_JSON = "data/base.json"; npx vitest run tests/auditoria/rendimiento.test.ts
 *  Mide la carga en frío de la base (3 lecturas simultáneas, como diseño + página + puesta al
 *  día), el tiempo de armar cada pantalla del analista y cuánto pesa lo que viaja al navegador. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/types";

const supabase = process.env.RS_PRUEBA_SUPABASE === "1";
const archivo = process.env.RS_BASE_JSON;

function cargarEnv(nombre: string): void {
  const ruta = path.join(process.cwd(), nombre);
  if (!fs.existsSync(ruta)) return;
  for (const linea of fs.readFileSync(ruta, "utf8").split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(linea.trim());
    if (m && m[2]) process.env[m[1]] = m[2];
  }
}

function medir<T>(fn: () => T): [T, number] {
  const t = performance.now();
  const r = fn();
  return [r, Math.round(performance.now() - t)];
}

const kb = (x: unknown) => Math.round(JSON.stringify(x).length / 1024);

describe.skipIf(!supabase && !archivo)("A9 · rendimiento con la base poblada", () => {
  it("mide carga, armado de pantallas y peso enviado", async () => {
    let db: Database;
    let carga = "";
    if (supabase) {
      cargarEnv(".env.local");
      delete process.env.VERCEL;
      vi.resetModules();
      const store = await import("@/lib/db/store");
      expect(store.modoSupabase).toBe(true);
      store.invalidarCache();
      const t = performance.now();
      const [a, b, c] = await Promise.all([store.leerBase(), store.leerBase(), store.leerBase()]);
      carga = `carga en frío desde Supabase (3 lecturas simultáneas): ${Math.round(performance.now() - t)} ms`;
      expect(b).toBe(a);
      expect(c).toBe(a);
      db = a;
    } else {
      const t = performance.now();
      db = JSON.parse(fs.readFileSync(path.resolve(archivo!), "utf8")) as Database;
      carga = `lectura del archivo ${archivo}: ${Math.round(performance.now() - t)} ms`;
    }
    const { hoyLima } = await import("@/lib/config");
    const { calcularKpisPanel } = await import("@/lib/kpis-panel");
    const { calcularAlertas } = await import("@/lib/alertas");
    const vistas = await import("@/lib/vistas/cartera");
    const { bandejaSolicitudes, leerFiltrosSolicitudes } = await import("@/lib/vistas/solicitudes");
    const hoy = hoyLima();

    const [, msKpis] = medir(() => calcularKpisPanel(db));
    const [alertas, msAlertas] = medir(() => calcularAlertas(db, hoy));
    const [cartera, msCartera] = medir(() => {
      const ix = vistas.indicesCartera(db);
      const todas = vistas.cuotasEnSeguimiento(db, ix, hoy);
      const pagina = vistas.filtrarCuotas(todas, vistas.leerFiltrosCartera({}));
      const indice = vistas.indiceClientes(db, ix, "");
      const ficha = vistas.fichaCliente(ix, indice.lista[0]?.id ?? "");
      return { todas: todas.length, pagina, indice, ficha };
    });
    const [bandeja, msSolicitudes] = medir(() => bandejaSolicitudes(db, leerFiltrosSolicitudes({})));

    const lineas = [
      `clientes ${db.clientes.length} · cuotas ${db.cuotas.length} · movimientos ${db.movimientos.length} · solicitudes ${db.solicitudes.length}`,
      carga,
      `panel del analista (KPIs): ${msKpis} ms`,
      `alertas de cobranza: ${msAlertas} ms (${alertas.length} alertas)`,
      `cartera y cobranza: ${msCartera} ms · ${cartera.todas} cuotas en seguimiento → envía ${cartera.pagina.filas.length} (≈ ${kb(cartera.pagina.filas)} KB) + ${cartera.indice.lista.length} clientes (≈ ${kb(cartera.indice.lista)} KB) + 1 ficha (≈ ${kb(cartera.ficha)} KB)`,
      `solicitudes: ${msSolicitudes} ms · ${bandeja.total} en la base → envía ${bandeja.filas.length} (≈ ${kb(bandeja.filas)} KB)`,
    ];
    process.stdout.write(`\n[A9] ${lineas.join("\n[A9] ")}\n`);
    expect(cartera.pagina.filas.length).toBeLessThanOrEqual(50);
    expect(bandeja.filas.length).toBeLessThanOrEqual(20);
  }, 300_000);
});
