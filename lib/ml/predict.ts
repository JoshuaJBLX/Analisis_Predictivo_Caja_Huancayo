import fs from "node:fs";
import path from "node:path";
import { artefactoKMeans, artefactoLogistica, bandaDe, type ArtefactoLogistica } from "@/lib/ml/artifacts";
import { obtenerParametros } from "@/lib/config";
import type { Banda, Cliente, FactorExplicacion, Segmento } from "@/lib/types";

export interface PerfilML {
  estado_cuenta: string;
  historial_crediticio: string;
  proposito: string;
  ahorro: string;
  antiguedad_empleo: string;
  cuota_sobre_ingreso: string;
  otros_deudores: string;
  anios_residencia: string;
  patrimonio: string;
  otros_planes_pago: string;
  vivienda: string;
  n_creditos_banco: string;
  tipo_empleo: string;
  dependientes: string;
  telefono: string;
  plazo_meses: number;
  monto_dm: number;
  edad: number;
}

export function perfilDesdeCliente(c: Cliente, plazoMeses = 18, montoReferencia = 2320): PerfilML {
  return {
    estado_cuenta: c.estado_cuenta, historial_crediticio: c.historial_crediticio,
    proposito: c.proposito, ahorro: c.ahorro, antiguedad_empleo: c.antiguedad_empleo,
    cuota_sobre_ingreso: c.cuota_sobre_ingreso, otros_deudores: c.otros_deudores,
    anios_residencia: c.anios_residencia, patrimonio: c.patrimonio,
    otros_planes_pago: c.otros_planes_pago, vivienda: c.vivienda,
    n_creditos_banco: c.n_creditos_banco, tipo_empleo: c.tipo_empleo,
    dependientes: c.dependientes, telefono: c.telefono,
    plazo_meses: plazoMeses, monto_dm: montoReferencia, edad: c.edad,
  };
}

/** Índices del vector one-hot en el ORDEN exacto del OneHotEncoder de scikit-learn. */
function indices(a: ArtefactoLogistica) {
  const mapa = new Map<string, number>();
  const limpio = (columna: string) => (columna.includes("__") ? columna.split("__").slice(1).join("__") : columna);
  a.columnas.forEach((colOriginal, i) => {
    const col = limpio(colOriginal);
    mapa.set(`columna:${col}`, i);
    for (const feature of a.features_categoricas) {
      for (const categoria of a.categorias_por_feature[feature] ?? []) {
        if (col === `${feature}_${categoria}`) mapa.set(`${feature}|${categoria}`, i);
      }
    }
    for (const feature of a.features_numericas) {
      if (col === feature) mapa.set(`num:${feature}`, i);
    }
  });
  return mapa;
}

const cacheIndices = new WeakMap<ArtefactoLogistica, Map<string, number>>();

export function preprocesar(perfil: PerfilML, a = artefactoLogistica()): number[] {
  let mapa = cacheIndices.get(a);
  if (!mapa) { mapa = indices(a); cacheIndices.set(a, mapa); }
  const vector = new Array<number>(a.coeficientes.length).fill(0);
  for (const feature of a.features_categoricas) {
    const valor = String(perfil[feature as keyof PerfilML] ?? "");
    const i = mapa.get(`${feature}|${valor}`);
    if (i !== undefined && i < vector.length) vector[i] = 1;
    // handle_unknown='ignore': una categoría no vista deja todos los indicators en 0.
  }
  for (const feature of a.features_numericas) {
    const i = mapa.get(`num:${feature}`);
    if (i === undefined) continue;
    const media = a.escalador.media[feature] ?? 0;
    const escala = a.escalador.escala[feature] ?? 1;
    vector[i] = ((Number(perfil[feature as keyof PerfilML]) || 0) - media) / escala;
  }
  return vector;
}

function sigmoide(z: number): number {
  return 1 / (1 + Math.exp(-Math.min(30, Math.max(-30, z))));
}

export function probRiesgo(perfil: PerfilML, a = artefactoLogistica()): number {
  const x = preprocesar(perfil, a);
  let z = a.intercepto;
  for (let i = 0; i < a.coeficientes.length; i++) z += a.coeficientes[i] * x[i];
  return sigmoide(z);
}

export function predecir(perfil: PerfilML, a = artefactoLogistica()): {
  prob_riesgo_bruta: number; banda: Banda; decision_sugerida: string;
} {
  const prob = probRiesgo(perfil, a);
  const banda = bandaDe(prob, a);
  const decision = banda === "Bajo"
    ? "Aprobación ágil"
    : banda === "Medio"
      ? "Evaluación reforzada: verificar ingresos y pedir garante"
      : "Aprobar solo con garantía; si no la hay, reducir monto o rechazar";
  return { prob_riesgo_bruta: prob, banda, decision_sugerida: decision };
}

/** Corrección de probabilidad a priori (5.2): logit(p') = logit(p) + logit(pi') - logit(pi). */
export function calibrar(prob: number, piOrigen = 0.3, piObjetivo = 0.044): number {
  const p = Math.min(0.999999, Math.max(0.000001, prob));
  const logit = (x: number) => Math.log(x / (1 - x));
  return sigmoide(logit(p) + logit(piObjetivo) - logit(piOrigen));
}

export function segmentar(plazoMeses: number, montoReferenciaUCI: number, edad: number): Segmento {
  const km = artefactoKMeans();
  const valores: Record<string, number> = {
    plazo_meses: plazoMeses,
    log_monto: Math.log(Math.max(1, montoReferenciaUCI)),
    edad,
  };
  let mejor = 0;
  let menor = Infinity;
  km.centroides_nombrados.forEach((c, i) => {
    let d2 = 0;
    km.features.forEach((f, j) => {
      const media = km.escalador.media[f] ?? 0;
      const escala = km.escalador.escala[f] ?? 1;
      const z = (valores[f] - media) / escala;
      d2 += (z - c.centroide[j]) ** 2;
    });
    if (d2 < menor) { menor = d2; mejor = i; }
  });
  return km.centroides_nombrados[mejor].segmento as Segmento;
}

export function explicar(perfil: PerfilML, a = artefactoLogistica()): FactorExplicacion[] {
  let mapa = cacheIndices.get(a);
  if (!mapa) { mapa = indices(a); cacheIndices.set(a, mapa); }
  const x = preprocesar(perfil, a);
  const factores: FactorExplicacion[] = [];
  for (let i = 0; i < x.length; i++) {
    if (x[i] === 0) continue;
    const contribucion = a.coeficientes[i] * x[i];
    const colOriginal = a.columnas[i] ?? `feature_${i}`;
    const col = colOriginal.includes("__") ? colOriginal.split("__").slice(1).join("__") : colOriginal;
    const etiqueta = a.etiquetas?.[colOriginal] ?? a.etiquetas?.[col] ?? col;
    factores.push({
      etiqueta,
      contribucion,
      direccion: contribucion >= 0 ? "sube" : "baja",
    });
  }
  return factores;
}

export function factoresTop(perfil: PerfilML): { suben: FactorExplicacion[]; bajan: FactorExplicacion[] } {
  const todos = explicar(perfil);
  return {
    suben: todos.filter((f) => f.direccion === "sube").sort((a, b) => b.contribucion - a.contribucion).slice(0, 5),
    bajan: todos.filter((f) => f.direccion === "baja").sort((a, b) => a.contribucion - b.contribucion).slice(0, 5),
  };
}

/** Traducción por percentil: un monto en soles se lleva a la escala UCI (DM) sin
 *  convertir monedas de 1973. Los límites por producto son supuestos documentados. */
export function montoAReferenciaUCI(montoSoles: number, productoCodigo: string): number {
  const producto = obtenerParametros().productos.find((p) => p.codigo === productoCodigo);
  const min = producto?.monto_min_soles ?? 300;
  const max = producto?.monto_max_soles ?? 120000;
  const percentil = Math.min(1, Math.max(0, (montoSoles - min) / (max - min || 1)));
  const montos = montosUCI();
  return montos[Math.min(montos.length - 1, Math.floor(percentil * (montos.length - 1)))];
}

let cacheMontos: number[] | null = null;
function montosUCI(): number[] {
  if (cacheMontos) return cacheMontos;
  const ruta = path.join(process.cwd(), "ml", "artifacts", "perfiles_uci.json");
  const filas = JSON.parse(fs.readFileSync(ruta, "utf8")) as { monto_dm: number }[];
  cacheMontos = filas.map((f) => f.monto_dm).sort((a, b) => a - b);
  return cacheMontos;
}

/** Cuota francesa: tasa del período derivada de la TEA y la frecuencia. */
export function tasaPeriodo(tea: number, frecuencia: string): number {
  const pagosPorAnio: Record<string, number> = {
    Mensual: 12, Quincenal: 24, Semanal: 52, Diaria: 365,
  };
  const n = pagosPorAnio[frecuencia] ?? 12;
  return Math.pow(1 + tea, 1 / n) - 1;
}

export function calcularCuota(monto: number, tea: number, frecuencia: string, numeroCuotas: number): number {
  const i = tasaPeriodo(tea, frecuencia);
  if (i === 0) return monto / numeroCuotas;
  return monto * i / (1 - Math.pow(1 + i, -numeroCuotas));
}
