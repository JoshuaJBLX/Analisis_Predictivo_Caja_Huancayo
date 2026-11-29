import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

type ModCartera = typeof import("@/lib/generador/cartera");
type ModStore = typeof import("@/lib/db/store");
type ModConfig = typeof import("@/lib/config");
type ModPuestaAlDia = typeof import("@/lib/generador/ponerAlDia");

const origen = process.cwd();
let temporal: string;
let mods: { cartera: ModCartera; store: ModStore; config: ModConfig; puesta: ModPuestaAlDia };

beforeAll(async () => {
  temporal = fs.mkdtempSync(path.join(os.tmpdir(), "riesgoscore-"));
  fs.mkdirSync(path.join(temporal, "config"), { recursive: true });
  fs.mkdirSync(path.join(temporal, "data"), { recursive: true });
  fs.copyFileSync(
    path.join(origen, "config", "parametros.json"),
    path.join(temporal, "config", "parametros.json"),
  );
  fs.cpSync(path.join(origen, "ml", "artifacts"), path.join(temporal, "ml", "artifacts"), { recursive: true });
  process.chdir(temporal);
  // Los módulos leen rutas con process.cwd() al cargarse: se importan después del chdir.
  vi.resetModules();
  mods = {
    cartera: await import("@/lib/generador/cartera"),
    store: await import("@/lib/db/store"),
    config: await import("@/lib/config"),
    puesta: await import("@/lib/generador/ponerAlDia"),
  };
});

afterAll(() => {
  process.chdir(origen);
  fs.rmSync(temporal, { recursive: true, force: true });
});

/** Los UUID se generan por ejecución para no colisionar en corridas repetidas; la
 *  determinismo exigido cubre los DATOS de negocio, no esos identificadores. */
async function huella() {
  const db = await mods.store.leerBase();
  const indiceCliente = new Map(db.clientes.map((c, i) => [c.id, i]));
  const indicePrestamo = new Map(db.prestamos.map((p, i) => [p.id, i]));
  return {
    clientes: db.clientes.map((c) => [c.codigo, c.perfil_uci_ref, c.edad, c.ingreso_mensual_soles]),
    solicitudes: db.solicitudes.map((s) => [indiceCliente.get(s.cliente_id), s.monto, s.prob_riesgo_bruta, s.prob_calibrada, s.banda]),
    prestamos: db.prestamos.map((p) => [indiceCliente.get(p.cliente_id), p.producto_id, p.monto, p.tea, p.frecuencia, p.n_cuotas, p.fecha_desembolso, p.destino_latente]),
    cuotas: db.cuotas.map((c) => [indicePrestamo.get(c.prestamo_id), c.numero, c.monto, c.fecha_vencimiento, c.estado]),
    kpis: db.kpi_diario.map((k) => [k.fecha, k.mora_simulada]),
  };
}

function reiniciar() {
  fs.rmSync(path.join(temporal, "data", "base.json"), { force: true });
  mods.store.invalidarCache();
}

describe("generador y puesta al día", () => {
  it("misma semilla produce exactamente la misma cartera", async () => {
    reiniciar();
    const primera = await mods.cartera.generarCorrida({ n_clientes: 50, semilla: 40129, admin_id: "admin-test" });
    const huella1 = await huella();
    reiniciar();
    const segunda = await mods.cartera.generarCorrida({ n_clientes: 50, semilla: 40129, admin_id: "admin-test" });
    const huella2 = await huella();
    expect(primera.conteos).toEqual(segunda.conteos);
    expect(huella2).toEqual(huella1);
    expect(huella1.clientes).toHaveLength(50);
    expect(huella1.cuotas.length).toBeGreaterThan(50);
  });

  it("genera la semilla por defecto desde config/parametros.json", async () => {
    reiniciar();
    const corrida = await mods.cartera.generarCorrida({ n_clientes: 50, admin_id: "admin-test" });
    expect(corrida.semilla).toBe(40129);
  });

  it("la puesta al día es idempotente y no crea movimientos duplicados", async () => {
    await mods.store.asegurarInicializado();
    const ayer = mods.config.sumarDias(mods.config.hoyLima(), -1);
    await mods.store.mutarBase((db) => {
      if (db.estado_sistema[0]) db.estado_sistema[0].ultima_fecha_procesada = ayer;
    });
    const primera = await mods.puesta.ponerAlDia();
    expect(primera.ok).toBe(true);
    const antes = await mods.store.leerBase();
    const cantidad = antes.movimientos.length;
    const segunda = await mods.puesta.ponerAlDia();
    expect(segunda.procesados).toBe(0);
    const despues = await mods.store.leerBase();
    expect(despues.movimientos).toHaveLength(cantidad);
    expect(despues.estado_sistema[0].ultima_fecha_procesada).toBe(mods.config.hoyLima());
  });

  it("ningún pago precede al desembolso, ninguna fecha supera hoy y los saldos cuadran", async () => {
    const db = await mods.store.leerBase();
    const hoy = mods.config.hoyLima();
    const desembolsos = new Map(db.prestamos.map((p) => [p.id, p.fecha_desembolso]));
    for (const c of db.cuotas) {
      if (c.fecha_pago) {
        expect(c.fecha_pago >= (desembolsos.get(c.prestamo_id) ?? "")).toBe(true);
        expect(c.fecha_pago <= hoy).toBe(true);
      }
      expect(c.fecha_vencimiento <= "2100-01-01").toBe(true);
    }
    for (const billetera of db.billeteras) {
      const suma = db.movimientos
        .filter((m) => m.billetera_id === billetera.id)
        .reduce((total, m) => total + (m.tipo === "egreso" || m.tipo === "pago_cuota" ? -m.monto : m.monto), 0);
      expect(Math.round(suma * 100) / 100).toBeCloseTo(billetera.saldo, 2);
    }
  });
});
