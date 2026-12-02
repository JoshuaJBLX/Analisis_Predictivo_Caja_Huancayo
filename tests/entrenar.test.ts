/** Capa 3 · Prueba obligatoria del plan 5.4 (auditoría A3, H-08):
 *  con los 1 000 datos UCI, el entrenamiento en TypeScript da un AUC igual al de
 *  scikit-learn ± 0,01, usando EXACTAMENTE la partición 70/30 del C2 (columna `conjunto`). */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { artefactoLogistica, artefactoMetricas } from "@/lib/ml/artifacts";
import { cargarFilasUCI, entrenarConParticion, entrenarLogistica } from "@/lib/ml/entrenar";

function particionC2() {
  const csv = fs.readFileSync(path.join(process.cwd(), "ml", "golden", "golden_predicciones.csv"), "utf8").trim().split(/\r?\n/);
  const cab = csv[0].split(",");
  const iId = cab.indexOf("id_credito");
  const iConj = cab.indexOf("conjunto");
  const conjunto = new Map(csv.slice(1).map((l) => { const c = l.split(","); return [Number(c[iId]), c[iConj]]; }));
  const filas = cargarFilasUCI();
  return {
    train: filas.filter((f) => conjunto.get(f.id_credito) === "Entrenamiento"),
    test: filas.filter((f) => conjunto.get(f.id_credito) === "Prueba"),
  };
}

describe("Capa 3 · entrenamiento en TypeScript (plan 5.4)", () => {
  const { train, test } = particionC2();
  const { modelo, metricas } = entrenarConParticion(train, test);

  it("usa la misma partición del C2: 700 de entrenamiento y 300 de prueba", () => {
    expect(train).toHaveLength(700);
    expect(test).toHaveLength(300);
  });

  it("da el mismo AUC de prueba que scikit-learn (0,731) ± 0,01", () => {
    const aucSklearn = (artefactoMetricas().oficiales as { auc_prueba: number }).auc_prueba;
    expect(Math.abs(metricas.auc - aucSklearn)).toBeLessThan(0.01);
  });

  it("reproduce la matriz de confusión oficial con umbral 0,15 (107/103/18/72)", () => {
    expect({ vn: metricas.vn, fp: metricas.fp, fn: metricas.fn, vp: metricas.vp }).toEqual({ vn: 107, fp: 103, fn: 18, vp: 72 });
  });

  it("llega a los mismos coeficientes que el modelo oficial de scikit-learn", () => {
    const oficial = artefactoLogistica();
    const max = Math.max(...oficial.coeficientes.map((c, i) => Math.abs(c - modelo.coeficientes[i])));
    // scikit-learn (L-BFGS) se detiene con tolerancia 1e-4; Newton llega al óptimo exacto. La
    // diferencia máxima observada es ≈ 0,005 en coeficientes de orden 1 (< 1 %): mismo modelo,
    // como confirman el AUC y la matriz de confusión idénticos.
    expect(max).toBeLessThan(1e-2);
    expect(Math.abs(oficial.intercepto - modelo.intercepto)).toBeLessThan(1e-2);
  });

  it("con su propia partición aleatoria también da un AUC razonable (no reemplaza a la prueba anterior)", () => {
    expect(entrenarLogistica(cargarFilasUCI(), 40129).metricas.auc).toBeGreaterThan(0.65);
  });
});
