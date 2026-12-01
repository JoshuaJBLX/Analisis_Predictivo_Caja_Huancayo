/** Auditoría A8 (plan A8.1–A8.3) · Validación completa del ZIP para Power BI sobre una cartera
 *  generada (modo local): formato de los CSV, claves, integridad referencial, dim_fecha continua,
 *  datos sensibles y que las medidas DAX de docs/POWERBI.md reproduzcan los KPIs de la app.
 *  Las medidas se «ejecutan» aquí en TypeScript con la MISMA lógica que el DAX documentado. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import JSZip from "jszip";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/types";

import { leerCsv, medidasDax, type Fila } from "./ayudas/powerbi";
const origen = process.cwd();
let tmp = "";
let db: Database;
let hoy = "";
let inicio = "";
const tablas: Record<string, Fila[]> = {};
let crudos: Record<string, Buffer> = {};
let kpisApp: { nombre: string; valor: number | null }[] = [];

beforeAll(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "rs-export-"));
  fs.mkdirSync(path.join(tmp, "config"), { recursive: true });
  fs.mkdirSync(path.join(tmp, "data"), { recursive: true });
  fs.copyFileSync(path.join(origen, "config", "parametros.json"), path.join(tmp, "config", "parametros.json"));
  fs.cpSync(path.join(origen, "ml", "artifacts"), path.join(tmp, "ml", "artifacts"), { recursive: true });
  process.chdir(tmp);
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  vi.resetModules();
  const store = await import("@/lib/db/store");
  const cartera = await import("@/lib/generador/cartera");
  const config = await import("@/lib/config");
  const { exportarEstrella } = await import("@/lib/export/estrella");
  const { calcularKpisPanel } = await import("@/lib/kpis-panel");
  await store.asegurarInicializado();
  await cartera.generarCorrida({ n_clientes: 120, semilla: 40129, admin_id: "auditoria-a8" });
  hoy = config.hoyLima();
  inicio = config.obtenerParametros().fecha_inicio;
  // Escenario realista para los KPIs de cobranza y de IA: recordatorios en cuotas que vencen
  // pronto y en cuotas ya pagadas, y opiniones de IA (una con dos opiniones el mismo día).
  await store.mutarBase((d) => {
    const proximas = d.cuotas.filter((c) => c.estado === "pendiente" && c.fecha_vencimiento >= hoy && c.fecha_vencimiento <= config.sumarDias(hoy, 7));
    proximas.slice(0, Math.ceil(proximas.length / 2)).forEach((c) => { c.recordatorio_enviado_en = `${hoy}T15:00:00.000Z`; });
    d.cuotas.filter((c) => c.estado === "pagada" || c.estado === "pagada_tarde").slice(0, 30)
      .forEach((c) => { c.recordatorio_enviado_en = `${c.fecha_vencimiento}T13:00:00.000Z`; });
    d.solicitudes.slice(0, 6).forEach((s, i) => {
      const base = { entidad_id: s.id, entidad_tipo: "solicitud" as const, proveedor: "gemini" as const, modelo: "simulado",
        prob: 0.5, confianza: "media" as const, factores: ["a", "b", "c"], explicacion: "x", latencia_ms: 1, fecha: hoy };
      d.opiniones_ia.push({ ...base, id: `op-${i}`, veredicto: i % 2 ? "paga" : "no_paga",
        coincide_con_ml: i % 3 !== 0, created_at: `${hoy}T10:0${i}:00.000Z` });
      if (i === 0) d.opiniones_ia.push({ ...base, id: "op-0b", proveedor: "openrouter", veredicto: "paga", coincide_con_ml: false, created_at: `${hoy}T11:00:00.000Z` });
    });
  });
  db = structuredClone(await store.leerBase());
  kpisApp = calcularKpisPanel(db);
  const resultado = await exportarEstrella(db);
  const zip = await JSZip.loadAsync(resultado.buffer);
  for (const nombre of Object.keys(zip.files).filter((n) => n.endsWith(".csv"))) {
    crudos[nombre] = await zip.file(nombre)!.async("nodebuffer");
    tablas[nombre.replace(".csv", "")] = leerCsv(new TextDecoder("utf-8", { fatal: true }).decode(crudos[nombre]).replace(/^﻿/, ""));
  }
  crudos = { ...crudos, "LEEME.txt": await zip.file("LEEME.txt")!.async("nodebuffer") };
  process.chdir(origen);
}, 300_000);

afterAll(() => {
  process.chdir(origen);
  fs.rmSync(tmp, { recursive: true, force: true });
});

const DIMENSIONES: [string, string][] = [
  ["dim_fecha", "fecha"], ["dim_cliente", "cliente_id"], ["dim_producto", "producto_id"], ["dim_frecuencia", "frecuencia"],
  ["dim_banda", "banda"], ["dim_segmento", "segmento"], ["dim_estado_cuota", "estado_cuota"], ["dim_region", "region"],
];
const HECHOS: [string, string][] = [
  ["fact_cuotas", "cuota_id"], ["fact_prestamos", "prestamo_id"], ["fact_movimientos", "movimiento_id"],
  ["fact_solicitudes", "solicitud_id"], ["fact_kpi_diario", "id"],
];
const RELACIONES: [string, string, string][] = [
  ["fact_cuotas", "fecha", "dim_fecha"], ["fact_cuotas", "cliente_id", "dim_cliente"], ["fact_cuotas", "estado_cuota", "dim_estado_cuota"],
  ["fact_prestamos", "fecha", "dim_fecha"], ["fact_prestamos", "cliente_id", "dim_cliente"], ["fact_prestamos", "producto_id", "dim_producto"],
  ["fact_prestamos", "frecuencia", "dim_frecuencia"], ["fact_prestamos", "banda", "dim_banda"], ["fact_prestamos", "segmento", "dim_segmento"],
  ["fact_movimientos", "fecha", "dim_fecha"], ["fact_movimientos", "cliente_id", "dim_cliente"],
  ["fact_solicitudes", "fecha", "dim_fecha"], ["fact_solicitudes", "cliente_id", "dim_cliente"], ["fact_solicitudes", "producto_id", "dim_producto"],
  ["fact_solicitudes", "frecuencia", "dim_frecuencia"], ["fact_solicitudes", "banda", "dim_banda"], ["fact_solicitudes", "segmento", "dim_segmento"],
  ["fact_kpi_diario", "fecha", "dim_fecha"], ["dim_cliente", "region", "dim_region"],
];

describe("A8 · formato e integridad del ZIP", () => {
  it("UTF-8 válido, BOM solo al inicio, encabezados snake_case, punto decimal y sin celdas con salto de línea", () => {
    for (const [nombre, buf] of Object.entries(crudos)) {
      const texto = new TextDecoder("utf-8", { fatal: true }).decode(buf);
      expect(texto.indexOf("﻿"), `${nombre}: BOM fuera del inicio`).toBeLessThanOrEqual(0);
      if (!nombre.endsWith(".csv")) continue;
      const cabecera = texto.replace(/^﻿/, "").split(/\r?\n/)[0].split(",");
      for (const c of cabecera) expect(c, `${nombre}: ${c}`).toMatch(/^[a-z][a-z0-9_]*$/);
    }
    for (const [nombre, filas] of Object.entries(tablas)) {
      for (const f of filas.slice(0, 500)) {
        for (const [col, v] of Object.entries(f)) {
          expect(v, `${nombre}.${col}: decimal con coma`).not.toMatch(/^-?\d+,\d+$/);
          expect(v, `${nombre}.${col}: salto de línea`).not.toMatch(/[\r\n]/);
        }
      }
    }
  });

  it("claves únicas y no vacías en las 8 dimensiones y los 5 hechos", () => {
    for (const [tabla, clave] of [...DIMENSIONES, ...HECHOS]) {
      const valores = tablas[tabla].map((f) => f[clave]);
      expect(valores.length, tabla).toBeGreaterThan(0);
      expect(valores.every((v) => v !== ""), `${tabla}.${clave} vacía`).toBe(true);
      expect(new Set(valores).size, `${tabla}.${clave} duplicada`).toBe(valores.length);
    }
  });

  it("integridad referencial de todas las relaciones de docs/POWERBI.md (sin nulos en claves foráneas)", () => {
    for (const [hecho, columna, dim] of RELACIONES) {
      const clave = DIMENSIONES.find(([d]) => d === dim)![1];
      const validos = new Set(tablas[dim].map((f) => f[clave]));
      const huerfanos = tablas[hecho].filter((f) => !validos.has(f[columna]));
      expect(huerfanos.length, `${hecho}.${columna} → ${dim}`).toBe(0);
    }
  });

  it("dim_fecha es continua desde el 1-ene-2025, llega hasta hoy y tiene columna de orden", () => {
    const fechas = tablas.dim_fecha.map((f) => f.fecha);
    expect(fechas[0]).toBe(inicio);
    expect(fechas).toContain(hoy);
    for (let i = 1; i < fechas.length; i++) {
      expect(Date.parse(`${fechas[i]}T00:00:00Z`) - Date.parse(`${fechas[i - 1]}T00:00:00Z`), fechas[i]).toBe(86_400_000);
    }
    for (const [dim] of DIMENSIONES) expect(Object.keys(tablas[dim][0]), dim).toContain("orden");
  });

  it("sin datos sensibles ni la verdad oculta del generador", () => {
    const prohibidas = /destino_latente|nombres|apellidos|dni|email|correo|password|fecha_nacimiento|ingreso_mensual|egreso_mensual/;
    for (const [nombre, filas] of Object.entries(tablas)) {
      for (const col of Object.keys(filas[0] ?? {})) expect(col, `${nombre}.${col}`).not.toMatch(prohibidas);
    }
    const todo = Object.values(crudos).map((b) => b.toString("utf8")).join("\n");
    for (const c of db.clientes.slice(0, 20)) expect(todo).not.toContain(`${c.nombres},${c.apellidos}`);
  });
});

describe("A8 · las medidas DAX reproducen los KPIs de la app (mismo día)", () => {
  it("6 KPIs calculables desde el ZIP coinciden con el panel del analista", () => {
    const m = medidasDax(tablas);
    for (const [nombre, valor] of Object.entries(m)) {
      const app = kpisApp.find((k) => k.nombre === nombre);
      expect(app, nombre).toBeDefined();
      expect(valor, `${nombre}: app ${app!.valor}`).not.toBeNull();
      expect(Math.abs(valor! - app!.valor!), `${nombre}: DAX ${valor} vs app ${app!.valor}`).toBeLessThan(1e-6);
    }
  });
});
