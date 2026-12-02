/** Auditoría A8 (plan A8.1–A8.2) · Exporta el ZIP desde el Supabase REAL (solo lectura) y compara
 *  las medidas DAX de docs/POWERBI.md con los KPIs que muestra la app el mismo día.
 *    $env:RS_PRUEBA_SUPABASE = "1"; npx vitest run tests/auditoria/export_supabase.test.ts
 *  No escribe en la base (no pasa por la ruta, que deja una línea en la bitácora). */
import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import { describe, expect, it, vi } from "vitest";
import { leerCsv, medidasDax, type Fila } from "../ayudas/powerbi";

const activa = process.env.RS_PRUEBA_SUPABASE === "1";

function cargarEnv(archivo: string): void {
  const ruta = path.join(process.cwd(), archivo);
  if (!fs.existsSync(ruta)) return;
  for (const linea of fs.readFileSync(ruta, "utf8").split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(linea.trim());
    if (m && m[2]) process.env[m[1]] = m[2];
  }
}

describe.skipIf(!activa)("A8 · exportación desde Supabase real", () => {
  it("el ZIP es válido y las medidas DAX coinciden con los KPIs de la app", async () => {
    cargarEnv(".env.local");
    delete process.env.VERCEL;
    vi.resetModules();
    const store = await import("@/lib/db/store");
    const { exportarEstrella } = await import("@/lib/export/estrella");
    const { calcularKpisPanel } = await import("@/lib/kpis-panel");
    expect(store.modoSupabase).toBe(true);
    const db = await store.leerBase();
    const inicio = performance.now();
    const resultado = await exportarEstrella(db);
    const ms = Math.round(performance.now() - inicio);
    const zip = await JSZip.loadAsync(resultado.buffer);
    const tablas: Record<string, Fila[]> = {};
    for (const nombre of Object.keys(zip.files).filter((n) => n.endsWith(".csv"))) {
      tablas[nombre.replace(".csv", "")] = leerCsv((await zip.file(nombre)!.async("string")).replace(/^﻿/, ""));
    }
    const app = calcularKpisPanel(db);
    const dax = medidasDax(tablas);
    const filas = Object.entries(dax).map(([nombre, valor]) => {
      const v = app.find((k) => k.nombre === nombre)?.valor ?? null;
      return `${nombre}: DAX ${valor === null ? "—" : valor.toFixed(4)} · app ${v === null ? "—" : v.toFixed(4)}`;
    });
    process.stdout.write(`\n[A8] ZIP ${resultado.nombre} en ${ms} ms · ${Object.entries(resultado.filas).map(([k, v]) => `${k.replace(".csv", "")} ${v}`).join(" · ")}\n[A8] ${filas.join("\n[A8] ")}\n`);
    for (const [nombre, valor] of Object.entries(dax)) {
      const v = app.find((k) => k.nombre === nombre)?.valor ?? null;
      if (v === null) expect(valor, nombre).toBeNull();
      else expect(Math.abs((valor ?? NaN) - v), nombre).toBeLessThan(1e-6);
    }
  }, 300_000);
});
