import fs from "node:fs";
import path from "node:path";
import type { Banda, Segmento } from "@/lib/types";

export interface ArtefactoLogistica {
  version: number;
  features_categoricas: string[];
  features_numericas: string[];
  categorias_por_feature: Record<string, string[]>;
  columnas: string[];
  escalador: { media: Record<string, number>; escala: Record<string, number> };
  coeficientes: number[];
  intercepto: number;
  umbral: number;
  bandas: { bajo_max: number; medio_max: number };
  costo_fn: number;
  costo_fp: number;
  etiquetas: Record<string, string>;
  metricas?: Record<string, unknown>;
}

export interface ArtefactoKMeans {
  version: number;
  features: string[];
  escalador: { media: Record<string, number>; escala: Record<string, number> };
  centroides_nombrados: { segmento: string; centroide: number[] }[];
  silueta?: number;
  inercia?: number;
}

export interface ArtefactoMetricas {
  oficiales?: Record<string, unknown>;
  comparacion_algoritmos?: Record<string, unknown>;
  hiperparametros?: Record<string, unknown>;
  [clave: string]: unknown;
}

const RUTA = path.join(process.cwd(), "ml", "artifacts");

function leer<T>(nombre: string): T {
  const ruta = path.join(RUTA, nombre);
  try {
    return JSON.parse(fs.readFileSync(ruta, "utf8")) as T;
  } catch (error) {
    throw new Error(`No se pudo leer ml/artifacts/${nombre}. Ejecuta npm run ml:export. Detalle: ${String(error)}`);
  }
}

let logisticaCache: ArtefactoLogistica | null = null;
let kmeansCache: ArtefactoKMeans | null = null;
let metricasCache: ArtefactoMetricas | null = null;

export function artefactoLogistica(): ArtefactoLogistica {
  if (!logisticaCache) logisticaCache = leer<ArtefactoLogistica>("logistica.json");
  return logisticaCache;
}

export function artefactoKMeans(): ArtefactoKMeans {
  if (!kmeansCache) kmeansCache = leer<ArtefactoKMeans>("kmeans.json");
  return kmeansCache;
}

export function artefactoMetricas(): ArtefactoMetricas {
  if (!metricasCache) metricasCache = leer<ArtefactoMetricas>("metricas_oficiales.json");
  return metricasCache;
}

export interface ResumenOficial {
  auc: number;
  recall: number;
  precision: number;
  costo: number;
  n_prueba: number;
  n_malos_prueba: number;
}

/** Métricas oficiales del C2 (prueba, umbral 0,15) en el mismo formato que el reentrenamiento,
 *  para mostrarlas lado a lado (plan 5.4; auditoría A3, H-40). Se calculan desde la matriz
 *  oficial guardada; no se reentrena nada. */
export function resumenOficial(): ResumenOficial {
  const o = artefactoMetricas().oficiales as {
    auc_prueba: number; matriz_confusion: { VN: number; FP: number; FN: number; VP: number };
  };
  const { VN, FP, FN, VP } = o.matriz_confusion;
  const { costo_fn, costo_fp } = artefactoLogistica();
  return {
    auc: o.auc_prueba,
    recall: VP / (VP + FN),
    precision: VP / (VP + FP),
    costo: FN * costo_fn + FP * costo_fp,
    n_prueba: VN + FP + FN + VP,
    n_malos_prueba: VP + FN,
  };
}

export function bandaDe(prob: number, a = artefactoLogistica()): Banda {
  // Convención acordada en docs/KPIS.md y docs/ARQUITECTURA.md:
  // Bajo p ≤ 0,15 · Medio 0,15 < p ≤ 0,50 · Alto p > 0,50.
  if (prob <= a.bandas.bajo_max) return "Bajo";
  if (prob <= a.bandas.medio_max) return "Medio";
  return "Alto";
}

export function nombreSegmento(indice: number): Segmento {
  const nombre = artefactoKMeans().centroides_nombrados[indice]?.segmento ?? "S3 · Adultos con créditos pequeños";
  return nombre as Segmento;
}
