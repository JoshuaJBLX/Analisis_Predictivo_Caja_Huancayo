/** Coherencia de la cartera generada (auditoría A1, hallazgos H-19, H-20 y H-28; plan 5.2 y Prompt 5).
 *  Antes: hoy no quedaba ningún préstamo vigente (mora de hoy 93 %–100 %), los buenos pagadores
 *  caían en mora por falta de saldo y las solicitudes se fechaban el día de la generación. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/types";

const SEMILLAS = [40129, 1, 2];
const N = 150;
const origen = process.cwd();
const carteras: Database[] = [];
let hoy = "";
let dias = 120;
let estimar: (n: number) => { filas: number };
let fechaLimaDe: (iso: string) => string;
const temporales: string[] = [];

const RATIO: Record<string, [number, number]> = {
  "< 20 %": [0.10, 0.20], "20 a 25 %": [0.20, 0.25], "25 a 35 %": [0.25, 0.35], "≥ 35 %": [0.35, 0.45],
};

beforeAll(async () => {
  for (const semilla of SEMILLAS) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "riesgoscore-cartera-"));
    temporales.push(tmp);
    fs.mkdirSync(path.join(tmp, "config"), { recursive: true });
    fs.mkdirSync(path.join(tmp, "data"), { recursive: true });
    fs.copyFileSync(path.join(origen, "config", "parametros.json"), path.join(tmp, "config", "parametros.json"));
    fs.cpSync(path.join(origen, "ml", "artifacts"), path.join(tmp, "ml", "artifacts"), { recursive: true });
    process.chdir(tmp);
    vi.resetModules();
    const store = await import("@/lib/db/store");
    const cartera = await import("@/lib/generador/cartera");
    const config = await import("@/lib/config");
    await cartera.generarCorrida({ n_clientes: N, semilla, admin_id: "prueba" });
    carteras.push(structuredClone(await store.leerBase()));
    hoy = config.hoyLima();
    dias = config.obtenerParametros().simulacion.dias_castigo;
    estimar = cartera.estimarFilas;
    fechaLimaDe = config.fechaLimaDe;
  }
  process.chdir(origen);
}, 120_000);

afterAll(() => {
  process.chdir(origen);
  for (const t of temporales) fs.rmSync(t, { recursive: true, force: true });
});

describe("cartera generada: coherente con el plan 5.2", () => {
  it("hoy hay préstamos en curso, terminados y atrasados (H-28)", () => {
    for (const db of carteras) {
      const porEstado = (e: string) => db.prestamos.filter((p) => p.estado === e).length;
      const total = db.prestamos.length;
      expect(porEstado("vigente") + porEstado("en_mora"), "préstamos en curso").toBeGreaterThan(total * 0.4);
      expect(porEstado("cancelado"), "préstamos terminados").toBeGreaterThan(total * 0.1);
    }
    const atrasados = carteras.map((db) => db.prestamos.filter((p) => p.estado === "en_mora" || p.estado === "castigado").length);
    expect(atrasados.reduce((s, v) => s + v, 0), "algún préstamo atrasado").toBeGreaterThan(0);
  });

  it("la mora simulada de hoy con el π' por defecto queda en un rango creíble (≈ 4,44 % real)", () => {
    const moras = carteras.map((db) => db.kpi_diario[db.kpi_diario.length - 1].mora_simulada);
    for (const m of moras) expect(m, "ninguna cartera con 100 % de mora").toBeLessThan(25);
    const promedio = moras.reduce((s, v) => s + v, 0) / moras.length;
    expect(promedio).toBeGreaterThan(0.5);
    expect(promedio).toBeLessThan(12);
  });

  it("los buenos pagadores no caen en mora por falta de saldo", () => {
    for (const db of carteras) {
      const pagadores = db.prestamos.filter((p) => p.destino_latente === "pagador");
      const atrasados = pagadores.filter((p) => p.estado === "en_mora" || p.estado === "castigado");
      expect(atrasados.length).toBeLessThanOrEqual(Math.ceil(pagadores.length * 0.02));
    }
  });

  it("el ingreso es coherente con la cuota y la categoría UCI cuota_sobre_ingreso (S-23)", () => {
    for (const db of carteras) {
      for (const c of db.clientes) {
        const rango = RATIO[c.cuota_sobre_ingreso];
        if (!rango) continue;
        const actual = db.prestamos.filter((p) => p.cliente_id === c.id)
          .sort((a, b) => b.fecha_desembolso.localeCompare(a.fecha_desembolso))[0];
        const cuota = db.cuotas.find((q) => q.prestamo_id === actual.id && q.numero === 1)!;
        const porMes = actual.frecuencia === "Diaria" ? 30 : actual.frecuencia === "Semanal" ? 30 / 7 : actual.frecuencia === "Quincenal" ? 2 : 1;
        const ratio = (cuota.monto * porMes) / c.ingreso_mensual_soles;
        expect(ratio, `${c.codigo} cuota/ingreso`).toBeLessThanOrEqual(rango[1] + 0.01);
        expect(c.egreso_mensual_soles / c.ingreso_mensual_soles + ratio, `${c.codigo} cuota+egreso`).toBeLessThanOrEqual(0.91);
      }
    }
  });

  it("las solicitudes se fechan antes de su desembolso, no el día de la generación (H-19)", () => {
    for (const db of carteras) {
      const solicitudes = new Map(db.solicitudes.map((s) => [s.id, s]));
      for (const p of db.prestamos) {
        const s = solicitudes.get(p.solicitud_id)!;
        expect(fechaLimaDe(s.created_at) <= p.fecha_desembolso).toBe(true);
        expect(fechaLimaDe(s.decidida_en!)).toBe(p.fecha_desembolso);
      }
      expect(new Set(db.solicitudes.map((s) => fechaLimaDe(s.created_at))).size).toBeGreaterThan(30);
    }
  });

  it("los préstamos de un cliente van uno después de otro y nada pasa de hoy", () => {
    for (const db of carteras) {
      for (const c of db.clientes) {
        const prestamos = db.prestamos.filter((p) => p.cliente_id === c.id)
          .sort((a, b) => a.fecha_desembolso.localeCompare(b.fecha_desembolso));
        for (let i = 1; i < prestamos.length; i++) {
          const ultimaCuotaAnterior = db.cuotas.filter((q) => q.prestamo_id === prestamos[i - 1].id)
            .reduce((m, q) => (q.fecha_vencimiento > m ? q.fecha_vencimiento : m), "");
          expect(prestamos[i].fecha_desembolso > ultimaCuotaAnterior, `${c.codigo} préstamos superpuestos`).toBe(true);
        }
        for (const p of prestamos) expect(p.fecha_desembolso <= hoy).toBe(true);
      }
      for (const q of db.cuotas) if (q.fecha_pago) expect(q.fecha_pago <= hoy).toBe(true);
    }
  });

  it("UCI 'Retrasos en el pasado' deja una cuota pagada tarde, no una deuda eterna", () => {
    let revisados = 0;
    for (const db of carteras) {
      for (const c of db.clientes.filter((x) => x.historial_crediticio === "Retrasos en el pasado")) {
        const prestamos = db.prestamos.filter((p) => p.cliente_id === c.id)
          .sort((a, b) => a.fecha_desembolso.localeCompare(b.fecha_desembolso));
        if (prestamos.length < 2) continue;
        revisados++;
        const cuotas = db.cuotas.filter((q) => q.prestamo_id === prestamos[0].id);
        expect(cuotas.some((q) => q.estado === "pagada_tarde"), `${c.codigo} sin atraso pasado`).toBe(true);
        expect(prestamos[0].estado).toBe("cancelado");
      }
    }
    expect(revisados).toBeGreaterThan(0);
  });

  it("castiga los préstamos con atraso mayor a S-21 y la estimación de filas se acerca a lo real (H-20)", () => {
    for (const db of carteras) {
      for (const p of db.prestamos.filter((x) => x.estado === "castigado")) {
        const atrasoMax = Math.max(...db.cuotas.filter((q) => q.prestamo_id === p.id && q.estado === "vencida").map((q) => q.dias_atraso));
        expect(atrasoMax).toBeGreaterThan(dias);
      }
      const reales = db.clientes.length + db.billeteras.length + db.movimientos.length +
        db.solicitudes.length + db.prestamos.length + db.cuotas.length;
      const estimadas = estimar(N).filas;
      expect(Math.abs(estimadas - reales) / reales).toBeLessThan(0.25);
    }
  });
});
