import fs from "node:fs";
import path from "node:path";
import { obtenerParametros } from "@/lib/config";
import type { Producto } from "@/lib/types";

/** S-13 (docs/SUPUESTOS.md; auditoría A4): traducción entre el monto UCI (marcos alemanes de 1973)
 *  y soles por PERCENTIL, sin convertir monedas. En soles, los montos siguen una lognormal
 *  truncada al rango [mínimo, máximo] de cada producto y anclada al ticket real de la Caja
 *  (S/ 14 124 = colocaciones / deudores, Memoria Anual 2025): la media sin truncar es el ticket y
 *  la dispersión (σ del logaritmo) es la misma de los montos UCI.
 *
 *  Antes el percentil se repartía en línea recta entre el mínimo y el máximo del producto, así que
 *  el préstamo típico de pequeña empresa salía cerca de S/ 100 000 (7 veces el ticket real) y el
 *  ingreso de 4 de cada 5 clientes pasaba el máximo de S/ 12 000 (S-12). */

let cacheMontos: number[] | null = null;
let cacheSigma: number | null = null;

export function montosUCI(): number[] {
  if (cacheMontos) return cacheMontos;
  const ruta = path.join(process.cwd(), "ml", "artifacts", "perfiles_uci.json");
  const filas = JSON.parse(fs.readFileSync(ruta, "utf8")) as { monto_dm: number }[];
  cacheMontos = filas.map((f) => f.monto_dm).sort((a, b) => a - b);
  return cacheMontos;
}

function sigmaLog(): number {
  if (cacheSigma !== null) return cacheSigma;
  const logs = montosUCI().map(Math.log);
  const media = logs.reduce((s, v) => s + v, 0) / logs.length;
  cacheSigma = Math.sqrt(logs.reduce((s, v) => s + (v - media) ** 2, 0) / logs.length);
  return cacheSigma;
}

/** Distribución normal estándar: Φ (Abramowitz y Stegun 7.1.26, error < 1,5e-7). */
function phi(z: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t
    * Math.exp(-(z * z) / 2);
  return z >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}

/** Inversa de Φ (algoritmo de Acklam, error relativo < 1,2e-9). */
function phiInversa(p: number): number {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const q = Math.min(1 - 1e-12, Math.max(1e-12, p));
  if (q < 0.02425) {
    const r = Math.sqrt(-2 * Math.log(q));
    return (((((c[0] * r + c[1]) * r + c[2]) * r + c[3]) * r + c[4]) * r + c[5]) / ((((d[0] * r + d[1]) * r + d[2]) * r + d[3]) * r + 1);
  }
  if (q > 1 - 0.02425) {
    const r = Math.sqrt(-2 * Math.log(1 - q));
    return -(((((c[0] * r + c[1]) * r + c[2]) * r + c[3]) * r + c[4]) * r + c[5]) / ((((d[0] * r + d[1]) * r + d[2]) * r + d[3]) * r + 1);
  }
  const r = q - 0.5;
  const s = r * r;
  return (((((a[0] * s + a[1]) * s + a[2]) * s + a[3]) * s + a[4]) * s + a[5]) * r
    / (((((b[0] * s + b[1]) * s + b[2]) * s + b[3]) * s + b[4]) * s + 1);
}

interface Rango { min: number; max: number }

function lognormal() {
  const sigma = sigmaLog();
  const ticket = Number(obtenerParametros().simulacion.ticket_promedio_real ?? 14124);
  return { mu: Math.log(ticket) - (sigma * sigma) / 2, sigma };
}

function rangoDe(producto: Producto | string): Rango {
  const p = typeof producto === "string"
    ? obtenerParametros().productos.find((x) => x.codigo === producto || x.id === producto)
    : producto;
  return { min: p?.monto_min_soles ?? 300, max: p?.monto_max_soles ?? 120000 };
}

/** Percentil UCI (de 0 a 1, rango medio) → soles del producto, redondeado a S/ 100. */
export function montoSolesDesdeUCI(montoDm: number, producto: Producto | string): number {
  const montos = montosUCI();
  let bajo = 0;
  let alto = montos.length;
  while (bajo < alto) {
    const medio = (bajo + alto) >> 1;
    if (montos[medio] < montoDm) bajo = medio + 1; else alto = medio;
  }
  const percentil = (bajo + 0.5) / montos.length;
  const { min, max } = rangoDe(producto);
  const { mu, sigma } = lognormal();
  const fMin = phi((Math.log(min) - mu) / sigma);
  const fMax = phi((Math.log(max) - mu) / sigma);
  const soles = Math.exp(mu + sigma * phiInversa(fMin + percentil * (fMax - fMin)));
  return Math.min(max, Math.max(min, Math.round(soles / 100) * 100));
}

/** Soles del producto → monto UCI de referencia (DM) con el mismo percentil (inversa de la anterior). */
export function montoUCIDesdeSoles(montoSoles: number, producto: Producto | string): number {
  const montos = montosUCI();
  const { min, max } = rangoDe(producto);
  const { mu, sigma } = lognormal();
  const fMin = phi((Math.log(min) - mu) / sigma);
  const fMax = phi((Math.log(max) - mu) / sigma);
  const f = phi((Math.log(Math.max(1, montoSoles)) - mu) / sigma);
  const percentil = Math.min(1, Math.max(0, (f - fMin) / (fMax - fMin || 1)));
  return montos[Math.min(montos.length - 1, Math.max(0, Math.round(percentil * montos.length - 0.5)))];
}
