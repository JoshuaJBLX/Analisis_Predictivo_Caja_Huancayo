import { describe, expect, it } from "vitest";
import { calcularKpiDiario } from "@/lib/generador/kpis";
import type { Cuota, Database, Prestamo } from "@/lib/types";

function base(): Database {
  return {
    usuarios_locales: [], perfiles: [], clientes: [], billeteras: [], movimientos: [],
    productos: [], solicitudes: [], prestamos: [], cuotas: [], recordatorios: [],
    notificaciones: [], opiniones_ia: [], corridas_generador: [], estado_sistema: [],
    modelos: [], bitacora: [], kpi_diario: [],
  };
}

const fecha = "2025-06-30";

function scenario(): Database {
  const db = base();
  db.prestamos.push({ id: "p1", cliente_id: "c1", fecha_desembolso: "2025-01-01" } as Prestamo);
  db.cuotas.push({ id: "q1", prestamo_id: "p1", capital: 100, interes: 10, monto: 110,
    fecha_vencimiento: "2025-05-01", estado: "vencida", dias_atraso: 60,
    monto_pagado: 0 } as Cuota);
  db.cuotas.push({ id: "q2", prestamo_id: "p1", capital: 50, interes: 5, monto: 55,
    fecha_vencimiento: fecha, estado: "pendiente", dias_atraso: 0,
    monto_pagado: 0 } as Cuota);
  db.cuotas.push({ id: "q3", prestamo_id: "p1", capital: 80, interes: 8, monto: 88,
    fecha_vencimiento: "2025-04-30", fecha_pago: "2025-04-29", estado: "pagada",
    dias_atraso: 0, monto_pagado: 88 } as Cuota);
  return db;
}

describe("KPI de mora simulada", () => {
  it("calcula saldo, atraso y conteos con la definición documentada", () => {
    const kpi = calcularKpiDiario(scenario(), fecha);
    expect(kpi.saldo_vigente).toBe(150);
    expect(kpi.saldo_atrasado).toBe(100);
    expect(kpi.mora_simulada).toBeCloseTo(66.6667, 3);
    expect(kpi.cuotas_exigibles).toBe(3);
    expect(kpi.cuotas_vencidas).toBe(1);
    expect(kpi.cuotas_pagadas_tiempo).toBe(1);
  });

  it("es idempotente: dos cálculos del mismo día dan los mismos valores", () => {
    const db = scenario();
    const primero = calcularKpiDiario(db, fecha);
    const segundo = calcularKpiDiario(db, fecha);
    expect({ ... primero, created_at: "" }).toEqual({ ...segundo, created_at: "" });
  });

  it("devuelve mora cero cuando no hay cartera exigible", () => {
    const kpi = calcularKpiDiario(base(), fecha);
    expect(kpi.mora_simulada).toBe(0);
    expect(kpi.saldo_vigente).toBe(0);
  });
});
