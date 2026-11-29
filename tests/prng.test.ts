import { describe, expect, it } from "vitest";
import { Bernoulli, crearPrng, entero, ponderado, seleccionar, semillaDesde } from "@/lib/generador/prng";

describe("PRNG determinista", () => {
  it("la misma semilla genera la misma secuencia", () => {
    const a = crearPrng(40129);
    const b = crearPrng(40129);
    const secuenciaA = Array.from({ length: 20 }, () => a());
    const secuenciaB = Array.from({ length: 20 }, () => b());
    expect(secuenciaA).toEqual(secuenciaB);
    expect(crearPrng(40130)()).not.toBe(secuenciaA[0]);
  });

  it("todos los valores están en [0, 1)", () => {
    const prng = crearPrng(semillaDesde("puesta-al-dia-2025-01-01"));
    for (let i = 0; i < 1000; i++) {
      const valor = prng();
      expect(valor).toBeGreaterThanOrEqual(0);
      expect(valor).toBeLessThan(1);
    }
  });

  it("entero, seleccionar y Bernoulli respetan sus rangos", () => {
    const prng = crearPrng(1);
    for (let i = 0; i < 200; i++) {
      const n = entero(prng, 3, 7);
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThanOrEqual(7);
      expect(["a", "b"]).toContain(seleccionar(prng, ["a", "b"]));
      expect(typeof Bernoulli(prng, 0.5)).toBe("boolean");
    }
  });

  it("ponderado elige según pesos y es reproducible", () => {
    const opciones = [{ valor: "A", peso: 70 }, { valor: "B", peso: 30 }];
    const conteo = (semilla: number) => {
      const prng = crearPrng(semilla);
      const resultados: Record<string, number> = { A: 0, B: 0 };
      for (let i = 0; i < 4000; i++) resultados[ponderado(prng, opciones)]++;
      return resultados;
    };
    expect(conteo(40129)).toEqual(conteo(40129));
    const resultados = conteo(40129);
    expect(resultados.A).toBeGreaterThan(resultados.B);
  });
});
