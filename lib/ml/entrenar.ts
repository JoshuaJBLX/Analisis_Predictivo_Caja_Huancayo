import fs from "node:fs";
import path from "node:path";
import { crearPrng } from "@/lib/generador/prng";
import { artefactoLogistica } from "@/lib/ml/artifacts";
import type { PerfilML } from "@/lib/ml/predict";

export interface FilaEntrenamiento extends PerfilML {
  id_credito: number;
  mal_pagador: number;
}

export interface MetricasEntrenamiento {
  n_entrenamiento: number;
  n_prueba: number;
  auc: number;
  exactitud: number;
  precision: number;
  recall: number;
  f1: number;
  vn: number; fp: number; fn: number; vp: number;
  costo: number;
  umbral: number;
}

interface ModeloTS {
  categorias: Record<string, string[]>;
  numericas: string[];
  coeficientes: number[];
  intercepto: number;
  media: Record<string, number>;
  escala: Record<string, number>;
}

export function cargarFilasUCI(): FilaEntrenamiento[] {
  const ruta = path.join(process.cwd(), "ml", "artifacts", "perfiles_uci.json");
  return JSON.parse(fs.readFileSync(ruta, "utf8")) as FilaEntrenamiento[];
}

function splitEstratificado<T extends { mal_pagador: number }>(filas: T[], semilla: number) {
  const prng = crearPrng(semilla);
  const clases = [0, 1].map((c) => filas.filter((f) => f.mal_pagador === c));
  const train: T[] = [];
  const test: T[] = [];
  for (const grupo of clases) {
    const mezcla = [...grupo].sort(() => prng() - 0.5);
    const nTest = Math.round(mezcla.length * 0.3);
    test.push(...mezcla.slice(0, nTest));
    train.push(...mezcla.slice(nTest));
  }
  return { train, test };
}

function construirMatriz(filas: FilaEntrenamiento[], categoricas: string[], numericas: string[], ajustar?: ModeloTS) {
  const media: Record<string, number> = {};
  const escala: Record<string, number> = {};
  for (const f of numericas) {
    const valores = filas.map((r) => Number(r[f as keyof FilaEntrenamiento]));
    const m = valores.reduce((a, b) => a + b, 0) / valores.length;
    const v = valores.reduce((a, b) => a + (b - m) ** 2, 0) / valores.length;
    media[f] = ajustar?.media[f] ?? m;
    escala[f] = (ajustar?.escala[f] ?? Math.sqrt(v)) || 1;
  }
  const anchos = new Map<string, number>();
  if (ajustar) {
    for (const k of Object.keys(ajustar.categorias)) anchos.set(k, ajustar.categorias[k].length);
  } else {
    for (const c of categoricas) {
      anchos.set(c, Array.from(new Set(filas.map((f) => String(f[c as keyof FilaEntrenamiento])))).length);
    }
  }
  const X = filas.map((fila) => {
    const vector: number[] = [];
    for (const c of categoricas) {
      const cats = ajustar?.categorias[c] ?? Array.from(new Set(filas.map((f) => String(f[c as keyof FilaEntrenamiento])))).sort();
      const valor = String(fila[c as keyof FilaEntrenamiento]);
      for (const cat of cats) vector.push(valor === cat ? 1 : 0);
    }
    for (const n of numericas) vector.push((Number(fila[n as keyof FilaEntrenamiento]) - media[n]) / escala[n]);
    return vector;
  });
  return {
    X, media, escala,
    categorias: Object.fromEntries(categoricas.map((c) => [c, ajustar?.categorias[c] ??
      Array.from(new Set(filas.map((f) => String(f[c as keyof FilaEntrenamiento])))).sort()])),
  };
}

/** Regresión logística L2 por Newton-Raphson: equivalente a scikit-learn con C del artefacto. */
export function entrenarLogistica(filas: FilaEntrenamiento[], semilla = 40129): {
  modelo: ModeloTS; metricas: MetricasEntrenamiento;
} {
  const categoricas = artefactoLogistica().features_categoricas;
  const numericas = artefactoLogistica().features_numericas;
  const { train, test } = splitEstratificado(filas, semilla);
  const { X, media, escala, categorias } = construirMatriz(train, categoricas, numericas);
  const y = train.map((f) => f.mal_pagador);
  const p = X[0]?.length ?? 0;
  const C = 1; // LogisticRegression(max_iter=3000) usa C=1 por defecto en el C2.
  const w = new Array<number>(p).fill(0);
  let b = 0;
  for (let iter = 0; iter < 30; iter++) {
    const grad = new Array<number>(p).fill(0);
    let gb = 0;
    const H = Array.from({ length: p }, () => new Array<number>(p).fill(0));
    let hb = 0;
    const hbv = new Array<number>(p).fill(0);
    for (let i = 0; i < X.length; i++) {
      const z = b + X[i].reduce((s, v, j) => s + v * w[j], 0);
      const prob = 1 / (1 + Math.exp(-Math.min(30, Math.max(-30, z))));
      const err = prob - y[i];
      gb += err;
      for (let j = 0; j < p; j++) grad[j] += err * X[i][j];
      const peso = Math.max(1e-6, prob * (1 - prob));
      hb += peso;
      for (let j = 0; j < p; j++) {
        hbv[j] += peso * X[i][j];
        for (let k = j; k < p; k++) H[j][k] += peso * X[i][j] * X[i][k];
      }
    }
    for (let j = 0; j < p; j++) {
      grad[j] += w[j] / C;
      H[j][j] += 1 / C;
      for (let k = 0; k < j; k++) H[j][k] = H[k][j];
    }
    // Sistema aumentado de Newton para [w, b]:
    // [ H   hbv ] [dw]   [grad]
    // [ hbv' hb  ] [db] = [gb ]
    const M = H.map((fila, j) => [...fila, hbv[j]]);
    M.push([...hbv, hb]);
    const paso = resolverSistema(M, [...grad, gb]);
    for (let j = 0; j < p; j++) w[j] -= paso[j];
    b -= paso[p];
    if (paso.every((v) => Math.abs(v) < 1e-8)) break;
  }

  const modelo: ModeloTS = { categorias, numericas, coeficientes: w, intercepto: b, media, escala };
  const probsTest = predecirMatriz(test, modelo);
  const metricas = evaluar(test.map((f) => f.mal_pagador), probsTest, 0.15);
  metricas.n_entrenamiento = train.length;
  metricas.n_prueba = test.length;
  return { modelo, metricas };
}

function predecirMatriz(filas: FilaEntrenamiento[], modelo: ModeloTS): number[] {
  const { X } = construirMatriz(filas, Object.keys(modelo.categorias), modelo.numericas, modelo);
  return X.map((fila) => {
    const z = modelo.intercepto + fila.reduce((s, v, j) => s + v * modelo.coeficientes[j], 0);
    return 1 / (1 + Math.exp(-Math.min(30, Math.max(-30, z))));
  });
}

/** Gauss-Jordan con pivoteo parcial para el sistema aumentado de Newton. */
function resolverSistema(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((fila, i) => [...fila, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivote = col;
    for (let fila = col + 1; fila < n; fila++) {
      if (Math.abs(M[fila][col]) > Math.abs(M[pivote][col])) pivote = fila;
    }
    [M[col], M[pivote]] = [M[pivote], M[col]];
    const d = M[col][col] || 1e-12;
    for (let j = col; j <= n; j++) M[col][j] /= d;
    for (let fila = 0; fila < n; fila++) {
      if (fila === col) continue;
      const factor = M[fila][col];
      for (let j = col; j <= n; j++) M[fila][j] -= factor * M[col][j];
    }
  }
  return M.map((fila) => fila[n]);
}

export function areaBajoCurva(y: number[], prob: number[]): number {
  const pares = y.map((valor, i) => ({ valor, prob: prob[i] })).sort((a, b) => a.prob - b.prob);
  const positivos = pares.filter((x) => x.valor === 1).length;
  const negativos = pares.length - positivos;
  if (!positivos || !negativos) return 0.5;
  let rankSuma = 0;
  pares.forEach((x, i) => { if (x.valor === 1) rankSuma += i + 1; });
  return (rankSuma - positivos * (positivos + 1) / 2) / (positivos * negativos);
}

export function evaluar(y: number[], prob: number[], umbral: number): MetricasEntrenamiento {
  let vn = 0, fp = 0, fn = 0, vp = 0;
  y.forEach((real, i) => {
    const pred = prob[i] >= umbral ? 1 : 0;
    if (real === 1 && pred === 1) vp++;
    else if (real === 1 && pred === 0) fn++;
    else if (real === 0 && pred === 1) fp++;
    else vn++;
  });
  const exactitud = (vp + vn) / y.length;
  const precision = vp + fp ? vp / (vp + fp) : 0;
  const recall = vp + fn ? vp / (vp + fn) : 0;
  const f1 = precision + recall ? 2 * precision * recall / (precision + recall) : 0;
  return {
    n_entrenamiento: 0, n_prueba: y.length, auc: areaBajoCurva(y, prob), exactitud,
    precision, recall, f1, vn, fp, fn, vp,
    costo: fn * 5 + fp * 1, umbral,
  };
}
