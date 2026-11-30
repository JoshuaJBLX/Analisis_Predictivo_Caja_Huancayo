/** Capa 3 · Reentrenamiento con la cartera simulada (plan 5.4; auditoría A3, H-40).
 *  Antes el botón "Reentrenar" volvía a entrenar con los 1 000 datos UCI, así que no demostraba
 *  nada nuevo. Ahora usa los préstamos de la cartera simulada: mismas 18 variables y objetivo
 *  "el préstamo llegó a más de 30 días de atraso". */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/types";

const origen = process.cwd();
let tmp = "";
let db: Database;
let hoy = "";
let filasDeCartera: typeof import("@/lib/ml/entrenar").filasDeCartera;
let entrenarLogistica: typeof import("@/lib/ml/entrenar").entrenarLogistica;
let resumenOficial: typeof import("@/lib/ml/artifacts").resumenOficial;
let artefactoLogistica: typeof import("@/lib/ml/artifacts").artefactoLogistica;

beforeAll(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "riesgoscore-reentrenar-"));
  fs.mkdirSync(path.join(tmp, "config"), { recursive: true });
  fs.mkdirSync(path.join(tmp, "data"), { recursive: true });
  fs.copyFileSync(path.join(origen, "config", "parametros.json"), path.join(tmp, "config", "parametros.json"));
  fs.cpSync(path.join(origen, "ml", "artifacts"), path.join(tmp, "ml", "artifacts"), { recursive: true });
  process.chdir(tmp);
  vi.resetModules();
  const store = await import("@/lib/db/store");
  const cartera = await import("@/lib/generador/cartera");
  const config = await import("@/lib/config");
  const entrenar = await import("@/lib/ml/entrenar");
  const artifacts = await import("@/lib/ml/artifacts");
  await cartera.generarCorrida({ n_clientes: 200, semilla: 40129, admin_id: "prueba" });
  db = structuredClone(await store.leerBase());
  hoy = config.hoyLima();
  filasDeCartera = entrenar.filasDeCartera;
  entrenarLogistica = entrenar.entrenarLogistica;
  resumenOficial = artifacts.resumenOficial;
  artefactoLogistica = artifacts.artefactoLogistica;
  process.chdir(origen);
}, 120_000);

afterAll(() => {
  process.chdir(origen);
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe("reentrenamiento con la cartera simulada (H-40)", () => {
  it("arma una fila por préstamo con cuotas exigibles y las mismas 18 variables del modelo oficial", () => {
    const filas = filasDeCartera(db, hoy);
    const exigibles = db.prestamos.filter((p) => db.cuotas.some((c) => c.prestamo_id === p.id && c.fecha_vencimiento <= hoy));
    expect(filas).toHaveLength(exigibles.length);
    const a = artefactoLogistica();
    for (const f of filas.slice(0, 20)) {
      const registro = f as unknown as Record<string, unknown>;
      for (const c of [...a.features_categoricas, ...a.features_numericas]) expect(registro[c], c).toBeDefined();
    }
  });

  it("el objetivo es 'llegó a más de 30 días de atraso' en alguna cuota exigible", () => {
    const filas = filasDeCartera(db, hoy);
    const exigibles = db.prestamos.filter((p) => db.cuotas.some((c) => c.prestamo_id === p.id && c.fecha_vencimiento <= hoy));
    const esperado = exigibles.map((p) =>
      db.cuotas.some((c) => c.prestamo_id === p.id && c.fecha_vencimiento <= hoy && c.dias_atraso > 30) ? 1 : 0);
    expect(filas.map((f) => f.mal_pagador)).toEqual(esperado);
    const positivos = esperado.filter((x) => x === 1).length;
    expect(positivos).toBeGreaterThan(0);
    expect(positivos).toBeLessThan(esperado.length);
  });

  it("entrena con partición 70/30 estratificada y es reproducible con la misma semilla", () => {
    const filas = filasDeCartera(db, hoy);
    const a = entrenarLogistica(filas, 40129);
    const b = entrenarLogistica(filas, 40129);
    expect(a.metricas).toEqual(b.metricas);
    expect(a.metricas.n_entrenamiento + a.metricas.n_prueba).toBe(filas.length);
    expect(Math.abs(a.metricas.n_prueba - filas.length * 0.3)).toBeLessThanOrEqual(1);
    expect(a.metricas.auc).toBeGreaterThan(0);
    expect(a.metricas.auc).toBeLessThanOrEqual(1);
  });

  it("las métricas oficiales para comparar salen del artefacto del C2 sin cambios", () => {
    const o = resumenOficial();
    expect(o.auc).toBeCloseTo(0.731, 3);
    expect(o.recall).toBeCloseTo(72 / 90, 6);
    expect(o.precision).toBeCloseTo(72 / 175, 6);
    expect(o.costo).toBe(193);
    expect(o.n_prueba).toBe(300);
    expect(o.n_malos_prueba).toBe(90);
  });
});
