import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { artefactoLogistica, artefactoMetricas, bandaDe } from "@/lib/ml/artifacts";
import { probRiesgo, segmentar, type PerfilML } from "@/lib/ml/predict";

function parsearCsv(texto: string): string[][] {
  const filas: string[][] = [];
  let campo = "";
  let fila: string[] = [];
  let entreComillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (entreComillas) {
      if (c === '"') {
        if (texto[i + 1] === '"') { campo += '"'; i++; } else entreComillas = false;
      } else campo += c;
    } else if (c === '"') entreComillas = true;
    else if (c === ",") { fila.push(campo); campo = ""; }
    else if (c === "\n") { fila.push(campo.replace(/\r$/, "")); filas.push(fila); fila = []; campo = ""; }
    else campo += c;
  }
  if (campo || fila.length) { fila.push(campo); filas.push(fila); }
  return filas;
}

const ruta = path.join(process.cwd(), "ml", "golden", "golden_predicciones.csv");
const tabla = parsearCsv(fs.readFileSync(ruta, "utf8"));
const cabecera = tabla[0];
const filas = tabla.slice(1).filter((f) => f.length === cabecera.length);
const categoricas = artefactoLogistica().features_categoricas;
const indice = (nombre: string) => cabecera.indexOf(nombre);
/** Las filas de entrenamiento llevan p_cv (cross_val_predict): vienen de modelos de
 *  cada pliegue y NO son reproducibles con los coeficientes del modelo final.
 *  Solo las 300 filas "Prueba" son fuera de muestra y deben coincidir exactamente. */
const fueraDeMuestra = filas.filter((f) => f[indice("conjunto")] === "Prueba");

function perfilDe(fila: string[]): PerfilML {
  const perfil = {} as Record<string, string | number>;
  for (const c of categoricas) perfil[c] = fila[indice(c)];
  perfil.plazo_meses = Number(fila[indice("plazo_meses")]);
  perfil.monto_dm = Number(fila[indice("monto_dm")]);
  perfil.edad = Number(fila[indice("edad")]);
  return perfil as unknown as PerfilML;
}

describe("golden de Machine Learning (C2 / UCI)", () => {
  it("el CSV tiene 1000 créditos con las 25 columnas acordadas", () => {
    expect(cabecera).toHaveLength(25);
    expect(filas).toHaveLength(1000);
    expect(indice("id_credito")).toBe(0);
    expect(indice("prob_modelo_final")).toBeGreaterThan(0);
  });

  it("reproduce las probabilidades del modelo final de Python en los 1000 créditos (error < 1e-6, plan 5.1)", () => {
    // Auditoría A3 (H-07): antes solo se comparaban los 300 de prueba.
    let maxError = 0;
    for (const fila of filas) {
      const esperado = Number(fila[indice("prob_modelo_final")]);
      maxError = Math.max(maxError, Math.abs(probRiesgo(perfilDe(fila)) - esperado));
    }
    expect(maxError).toBeLessThan(1e-6);
  });

  it("reproduce las 300 probabilidades fuera de muestra con el artefacto JSON", () => {
    expect(fueraDeMuestra).toHaveLength(300);
    let maxError = 0;
    for (const fila of fueraDeMuestra) {
      const esperado = Number(fila[indice("prob")]);
      const obtenido = probRiesgo(perfilDe(fila));
      maxError = Math.max(maxError, Math.abs(obtenido - esperado));
    }
    expect(maxError).toBeLessThan(1e-6);
  });

  it("reproduce las bandas fuera de muestra y los segmentos de los 1000 créditos", () => {
    for (const fila of fueraDeMuestra) {
      expect(bandaDe(probRiesgo(perfilDe(fila)))).toBe(fila[indice("banda")]);
    }
    for (const fila of filas) {
      const perfil = perfilDe(fila);
      expect(segmentar(perfil.plazo_meses, perfil.monto_dm, perfil.edad)).toBe(fila[indice("segmento")]);
    }
  });

  it("conserva las métricas oficiales del cuaderno C2", () => {
    const oficiales = artefactoMetricas().oficiales as {
      auc_cv_media: number; auc_cv_desv: number; auc_prueba: number; umbral: number;
      matriz_confusion: { VN: number; FP: number; FN: number; VP: number };
      bandas: Record<string, { creditos: number }>;
      kmeans: { creditos_por_segmento: Record<string, number> };
    };
    expect(oficiales.auc_cv_media).toBeCloseTo(0.804, 3);
    expect(oficiales.auc_cv_desv).toBeCloseTo(0.037, 3);
    expect(oficiales.auc_prueba).toBeCloseTo(0.731, 3);
    expect(oficiales.umbral).toBe(0.15);
    expect(oficiales.matriz_confusion).toMatchObject({ VN: 107, FP: 103, FN: 18, VP: 72 });
    expect(Object.values(oficiales.bandas).map((b) => b.creditos)).toEqual([415, 332, 253]);
    expect(Object.values(oficiales.kmeans.creditos_por_segmento)).toEqual([287, 516, 197]);
  });
});
