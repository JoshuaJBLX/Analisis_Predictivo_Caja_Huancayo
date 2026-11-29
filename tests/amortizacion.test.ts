import { describe, expect, it } from "vitest";
import { cronograma, redondear } from "@/lib/generador/amortizacion";
import { calcularCuota, calibrar, tasaPeriodo } from "@/lib/ml/predict";

describe("amortización francesa", () => {
  const plan = cronograma({
    monto: 12000, tea: 0.36, frecuencia: "Mensual", n_cuotas: 12, fecha_desembolso: "2025-01-31",
  });

  it("amortiza exactamente el capital y termina con saldo cero", () => {
    expect(plan).toHaveLength(12);
    const capital = plan.reduce((s, c) => s + c.capital, 0);
    expect(redondear(capital)).toBe(12000);
    expect(plan.at(-1)?.saldo_final).toBe(0);
  });

  it("la tasa del período es coherente con la TEA", () => {
    const i = tasaPeriodo(0.36, "Mensual");
    expect(Math.pow(1 + i, 12) - 1).toBeCloseTo(0.36, 10);
    expect(calcularCuota(12000, 0.36, "Mensual", 12)).toBeCloseTo(plan[0].monto, 2);
  });

  it("los intereses bajan, el capital sube y las fechas son mensuales", () => {
    for (let i = 1; i < plan.length; i++) {
      expect(plan[i].interes).toBeLessThan(plan[i - 1].interes);
      expect(plan[i].capital).toBeGreaterThan(plan[i - 1].capital);
    }
    expect(plan[0].fecha_vencimiento).toBe("2025-03-02");
    expect(plan[1].fecha_vencimiento).toBe("2025-04-01");
  });

  it("acepta frecuencias cortas sin dividir la TEA de forma plana", () => {
    const diaria = tasaPeriodo(0.36, "Diaria");
    expect(Math.pow(1 + diaria, 365) - 1).toBeCloseTo(0.36, 9);
    expect(diaria).toBeLessThan(0.36 / 365);
  });
});

describe("corrección de probabilidad a priori", () => {
  it("es neutra cuando el prior no cambia", () => {
    expect(calibrar(0.42, 0.30, 0.30)).toBeCloseTo(0.42, 10);
  });

  it("mueve la probabilidad hacia el objetivo 4,4 %", () => {
    expect(calibrar(0.30, 0.30, 0.044)).toBeCloseTo(0.044, 10);
    expect(calibrar(0.30, 0.30, 0.044)).toBeLessThan(calibrar(0.50, 0.30, 0.044));
  });
});
