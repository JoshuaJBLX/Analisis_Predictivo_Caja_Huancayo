/** Auditoría A4 · Medición de la cartera generada (no es una prueba de aprobado/fallido).
 *  Solo corre con:  $env:RS_MEDIR_CARTERA = "1"; npx vitest run tests/auditoria/medir_cartera.test.ts
 *  Genera carteras en carpetas temporales (modo local) e imprime indicadores de coherencia. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it, vi } from "vitest";

const activa = process.env.RS_MEDIR_CARTERA === "1";
const SEMILLAS = (process.env.RS_SEMILLAS ?? "40129,7,2026").split(",").map(Number);
const N = Number(process.env.RS_N_CLIENTES ?? 150);
const PIS = (process.env.RS_PIS ?? "").split(",").filter(Boolean).map(Number);

describe.skipIf(!activa)("medición de la cartera generada", () => {
  it("imprime indicadores por semilla", async () => {
    const origen = process.cwd();
    const filas: Record<string, unknown>[] = [];
    const combinaciones = (PIS.length ? PIS : [undefined]).flatMap((pi) => SEMILLAS.map((semilla) => ({ pi, semilla })));
    for (const { pi, semilla } of combinaciones) {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "rs-medir-"));
      fs.mkdirSync(path.join(tmp, "config"), { recursive: true });
      fs.mkdirSync(path.join(tmp, "data"), { recursive: true });
      fs.copyFileSync(path.join(origen, "config", "parametros.json"), path.join(tmp, "config", "parametros.json"));
      fs.cpSync(path.join(origen, "ml", "artifacts"), path.join(tmp, "ml", "artifacts"), { recursive: true });
      process.chdir(tmp);
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      vi.resetModules();
      const store = await import("@/lib/db/store");
      const cartera = await import("@/lib/generador/cartera");
      const { pagadaAl } = await import("@/lib/generador/kpis");
      const { hoyLima } = await import("@/lib/config");
      await store.asegurarInicializado();
      await cartera.generarCorrida({ n_clientes: N, semilla, admin_id: "medicion", pi_objetivo: pi });
      const db = await store.leerBase();
      const hoy = hoyLima();
      const kpi = db.kpi_diario[db.kpi_diario.length - 1];
      const activos = db.prestamos.filter((p) => db.cuotas.some((c) => c.prestamo_id === p.id && !pagadaAl(c, hoy)));
      const enMora = db.prestamos.filter((p) => p.estado === "en_mora");
      const pagadoresEnMora = enMora.filter((p) => p.destino_latente === "pagador");
      const fallidasPagador = db.cuotas.filter((c) => c.estado === "vencida" &&
        db.prestamos.find((p) => p.id === c.prestamo_id)?.destino_latente === "pagador").length;
      const mora2026 = db.kpi_diario.filter((k) => k.fecha >= "2026-01-01").map((k) => k.mora_simulada);
      const actuales = db.prestamos.filter((p) => !db.prestamos.some((q) => q.cliente_id === p.cliente_id && q.fecha_desembolso > p.fecha_desembolso));
      filas.push({
        "π'": pi ?? "defecto",
        semilla,
        "% morosos (préstamo actual)": Math.round((1000 * actuales.filter((p) => p.destino_latente === "moroso").length) / actuales.length) / 10,
        castigados: db.prestamos.filter((p) => p.estado === "castigado").length,
        prestamos: db.prestamos.length,
        "% con saldo hoy": Math.round((100 * activos.length) / db.prestamos.length),
        "en mora": enMora.length,
        "pagadores en mora": pagadoresEnMora.length,
        "cuotas vencidas de pagadores": fallidasPagador,
        "% morosos (destino)": Math.round((1000 * db.prestamos.filter((p) => p.destino_latente === "moroso").length) / db.prestamos.length) / 10,
        "mora hoy %": Math.round(kpi.mora_simulada * 100) / 100,
        "mora prom. 2026 %": Math.round((mora2026.reduce((s, v) => s + v, 0) / Math.max(1, mora2026.length)) * 100) / 100,
        "saldo vigente hoy": kpi.saldo_vigente,
        "saldo mínimo billetera": Math.min(...db.billeteras.map((b) => b.saldo)),
        "movs/cliente": Math.round((10 * db.movimientos.length) / db.clientes.length) / 10,
        "cuotas/cliente": Math.round((10 * db.cuotas.length) / db.clientes.length) / 10,
        "préstamos/cliente": Math.round((100 * db.prestamos.length) / db.clientes.length) / 100,
        "KB/cliente": Math.round(fs.statSync(path.join(tmp, "data", "base.json")).size / 1024 / db.clientes.length),
      });
      process.chdir(origen);
      fs.rmSync(tmp, { recursive: true, force: true });
    }
    console.table(filas);
  }, 600_000);
});
