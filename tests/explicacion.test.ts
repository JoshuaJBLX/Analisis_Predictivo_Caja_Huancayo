/** Explicación de cada decisión (auditoría A3): los factores "sube / baja" deben ser exactamente
 *  los sumandos del logit del modelo oficial, con el signo correcto. */
import { describe, expect, it } from "vitest";
import { artefactoLogistica } from "@/lib/ml/artifacts";
import { cargarFilasUCI } from "@/lib/ml/entrenar";
import { explicar, factoresTop, probRiesgo } from "@/lib/ml/predict";

const logit = (p: number) => Math.log(p / (1 - p));

describe("factores de explicación del modelo oficial", () => {
  const perfiles = cargarFilasUCI();
  const a = artefactoLogistica();

  it("intercepto + suma de contribuciones = logit de la probabilidad (los 1000 créditos UCI)", () => {
    let maxError = 0;
    for (const perfil of perfiles) {
      const suma = a.intercepto + explicar(perfil).reduce((s, f) => s + f.contribucion, 0);
      maxError = Math.max(maxError, Math.abs(suma - logit(probRiesgo(perfil))));
    }
    expect(maxError).toBeLessThan(1e-9);
  });

  it("'sube' son contribuciones positivas (más riesgo) y 'baja' negativas, ordenadas por fuerza", () => {
    for (const perfil of perfiles.slice(0, 200)) {
      const { suben, bajan } = factoresTop(perfil);
      expect(suben.every((f) => f.contribucion >= 0)).toBe(true);
      expect(bajan.every((f) => f.contribucion < 0)).toBe(true);
      for (let i = 1; i < suben.length; i++) expect(suben[i - 1].contribucion).toBeGreaterThanOrEqual(suben[i].contribucion);
      for (let i = 1; i < bajan.length; i++) expect(bajan[i - 1].contribucion).toBeLessThanOrEqual(bajan[i].contribucion);
    }
  });

  it("un plazo más largo sube el riesgo y más edad lo baja (signos coherentes con los datos)", () => {
    const base = perfiles[0];
    expect(probRiesgo({ ...base, plazo_meses: 48 })).toBeGreaterThan(probRiesgo({ ...base, plazo_meses: 12 }));
    expect(probRiesgo({ ...base, edad: 60 })).toBeLessThan(probRiesgo({ ...base, edad: 25 }));
  });
});
