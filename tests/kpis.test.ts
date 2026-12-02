/** KPI diario de la cartera simulada (plan 4.3). Hallazgo H-21: la fórmula anterior
 *  dividía el saldo vencido entre sí mismo (solo daba 0 % o 100 %) y usaba estados futuros. */
import { describe, expect, it } from "vitest";
import { calcularKpiDiario, estadoPrestamo, recalcularKpisHistorico } from "@/lib/generador/kpis";
import type { Cuota, Database, Prestamo } from "@/lib/types";

function base(): Database {
  return {
    usuarios_locales: [], perfiles: [], clientes: [], billeteras: [], movimientos: [],
    productos: [], solicitudes: [], prestamos: [], cuotas: [], recordatorios: [],
    notificaciones: [], opiniones_ia: [], corridas_generador: [], estado_sistema: [],
    modelos: [], bitacora: [], kpi_diario: [],
  };
}

function prestamo(id: string, desembolso = "2025-01-01"): Prestamo {
  return { id, cliente_id: `c-${id}`, fecha_desembolso: desembolso } as Prestamo;
}

function cuota(prestamoId: string, numero: number, vencimiento: string, capital: number,
  pago?: { fecha: string }): Cuota {
  return {
    id: `${prestamoId}-q${numero}`, prestamo_id: prestamoId, numero, fecha_vencimiento: vencimiento,
    capital, interes: 0, monto: capital, monto_pagado: pago ? capital : 0, dias_atraso: 0,
    estado: pago ? (pago.fecha > vencimiento ? "pagada_tarde" : "pagada") : "vencida",
    fecha_pago: pago?.fecha, created_at: "t",
  } as Cuota;
}

const F = "2025-06-30";

/** Cartera de dos préstamos de 1 000 cada uno, 10 cuotas mensuales de 100:
 *  · p1 al día (pagó todo lo vencido);
 *  · p2 dejó de pagar desde el 2025-05-01 (60 días de atraso a la fecha F). */
function cartera(): Database {
  const db = base();
  db.prestamos.push(prestamo("p1"), prestamo("p2"));
  for (let n = 1; n <= 10; n++) {
    const venc = `2025-${String(n + 1).padStart(2, "0")}-01`; // 2025-02-01 … 2025-11-01
    db.cuotas.push(cuota("p1", n, venc, 100, venc <= F ? { fecha: venc } : undefined));
    const pagaP2 = venc < "2025-05-01";
    db.cuotas.push(cuota("p2", n, venc, 100, pagaP2 ? { fecha: venc } : undefined));
  }
  // Las cuotas futuras quedan "pendiente" (todavía no vencen).
  for (const c of db.cuotas) if (!c.fecha_pago && c.fecha_vencimiento > F) c.estado = "pendiente";
  return db;
}

describe("KPI de mora simulada (plan 4.3)", () => {
  it("mora = saldo de préstamos con atraso > 30 días / saldo total vigente (incluye cuotas futuras)", () => {
    const kpi = calcularKpiDiario(cartera(), F);
    // p1 pagó 5 cuotas (feb–jun) → saldo 500. p2 pagó 3 (feb–abr) → saldo 700, con 60 días de atraso.
    expect(kpi.saldo_vigente).toBe(1200);
    expect(kpi.saldo_atrasado).toBe(700);
    expect(kpi.mora_simulada).toBeCloseTo((700 / 1200) * 100, 6);
    // La fórmula anterior daba 100 % aquí: no puede ser 0 ni 100.
    expect(kpi.mora_simulada).toBeGreaterThan(0);
    expect(kpi.mora_simulada).toBeLessThan(100);
  });

  it("un atraso de 30 días o menos todavía no es mora; 31 sí", () => {
    const db = base();
    db.prestamos.push(prestamo("p"));
    db.cuotas.push(cuota("p", 1, "2025-06-01", 100), cuota("p", 2, "2025-07-01", 100));
    db.cuotas[1].estado = "pendiente";
    expect(calcularKpiDiario(db, "2025-07-01").mora_simulada).toBe(0);   // 30 días
    expect(calcularKpiDiario(db, "2025-07-02").mora_simulada).toBe(100); // 31 días, todo el saldo del préstamo
  });

  it("calcula 'a la fecha': una cuota pagada tarde estaba impaga antes de su pago", () => {
    const db = base();
    db.prestamos.push(prestamo("p"), prestamo("q"));
    db.cuotas.push(cuota("p", 1, "2025-03-01", 100, { fecha: "2025-05-15" })); // pagada 75 días tarde
    db.cuotas.push(cuota("q", 1, "2025-03-01", 100, { fecha: "2025-03-01" }), cuota("q", 2, "2025-09-01", 300));
    db.cuotas[2].estado = "pendiente";
    expect(calcularKpiDiario(db, "2025-04-15").mora_simulada).toBeCloseTo(25, 6); // 100 / (100 + 300)
    expect(calcularKpiDiario(db, "2025-06-01").mora_simulada).toBe(0);            // ya la pagó
  });

  it("cuenta cuotas exigibles, vencidas, pagadas a tiempo y en riesgo a esa fecha", () => {
    const kpi = calcularKpiDiario(cartera(), F);
    expect(kpi.cuotas_exigibles).toBe(10);        // 5 de cada préstamo vencen hasta F
    expect(kpi.cuotas_pagadas_tiempo).toBe(8);    // p1: 5, p2: 3
    expect(kpi.cuotas_vencidas).toBe(2);          // p2: mayo y junio
    expect(kpi.cuotas_en_riesgo).toBe(4);         // 2 vencidas + 2 que vencen el 1-jul (≤ 7 días)
  });

  it("ignora préstamos aún no desembolsados", () => {
    const db = cartera();
    db.prestamos.push(prestamo("futuro", "2025-12-01"));
    db.cuotas.push(cuota("futuro", 1, "2026-01-01", 5000));
    expect(calcularKpiDiario(db, F).saldo_vigente).toBe(1200);
  });

  it("es idempotente y devuelve mora cero sin cartera", () => {
    const db = cartera();
    const a = calcularKpiDiario(db, F);
    const b = calcularKpiDiario(db, F);
    expect({ ...a, created_at: "" }).toEqual({ ...b, created_at: "" });
    expect(calcularKpiDiario(base(), F).mora_simulada).toBe(0);
  });

  it("castigo (S-21): con atraso > 120 días el préstamo sale del numerador y del denominador", () => {
    const db = base();
    db.prestamos.push(prestamo("viejo"), prestamo("sano"));
    db.cuotas.push(cuota("viejo", 1, "2025-01-15", 900));                       // 166 días de atraso al 30-jun
    db.cuotas.push(cuota("sano", 1, "2025-09-01", 100));
    db.cuotas[1].estado = "pendiente";
    const kpi = calcularKpiDiario(db, F);
    expect(kpi.saldo_vigente).toBe(100);
    expect(kpi.mora_simulada).toBe(0);
    expect(estadoPrestamo(db.cuotas.filter((c) => c.prestamo_id === "viejo"), F)).toBe("castigado");
    // A los 100 días todavía no estaba castigado: contaba como mora.
    expect(calcularKpiDiario(db, "2025-04-25").mora_simulada).toBeCloseTo(90, 6);
    expect(estadoPrestamo(db.cuotas.filter((c) => c.prestamo_id === "viejo"), "2025-04-25")).toBe("en_mora");
  });

  it("el histórico recalculado tiene valores intermedios (no solo 0 % / 100 %)", () => {
    const db = cartera();
    recalcularKpisHistorico(db, "2025-01-01", F);
    const valores = new Set(db.kpi_diario.map((k) => Math.round(k.mora_simulada * 100) / 100));
    expect([...valores].some((v) => v > 0 && v < 100)).toBe(true);
    expect(db.kpi_diario).toHaveLength(181);
  });
});
