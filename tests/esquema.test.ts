/** H-01 · El esquema SQL de Supabase debe ser espejo del modelo de la app (lib/types.ts).
 *  Si el código escribe una columna que no existe, o deja vacía una columna obligatoria,
 *  Postgres rechaza la fila y la demo se rompe en producción. Esta prueba lo detecta
 *  sin necesitar una base real. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Notificacion, OpinionIA, Recordatorio } from "@/lib/types";

interface Columna { nombre: string; obligatoria: boolean }

/** Lee las columnas de cada CREATE TABLE y de cada ALTER TABLE … ADD COLUMN de las migraciones. */
function columnasSQL(): Map<string, Columna[]> {
  const carpeta = path.join(origen, "supabase", "migrations");
  const sql = fs.readdirSync(carpeta).filter((f) => f.endsWith(".sql")).sort()
    .map((f) => fs.readFileSync(path.join(carpeta, f), "utf8")).join("\n");
  const tablas = new Map<string, Columna[]>();
  const agregadas = [...sql.matchAll(/alter table public\.(\w+) add column (?:if not exists )?([a-z_]+) [a-z]+([^;]*);/g)];
  for (const m of sql.matchAll(/create table public\.(\w+) \(([\s\S]*?)\n\);/g)) {
    const columnas: Columna[] = [];
    for (const linea of m[2].split("\n")) {
      const t = linea.trim();
      const c = /^([a-z_]+)\s+(text|integer|bigint|numeric|boolean|date|timestamptz|jsonb|text\[\])\b(.*)$/.exec(t);
      if (!c || c[1] === "constraint") continue;
      const resto = c[3];
      const obligatoria = /not null/.test(resto) && !/default|generated/.test(resto) && !/primary key/.test(resto);
      columnas.push({ nombre: c[1], obligatoria: obligatoria || /primary key/.test(resto) });
    }
    tablas.set(m[1], columnas);
  }
  for (const a of agregadas) {
    tablas.get(a[1])?.push({ nombre: a[2], obligatoria: /not null/.test(a[3]) && !/default/.test(a[3]) });
  }
  return tablas;
}

const origen = process.cwd();
let temporal: string;
let base: Record<string, Record<string, unknown>[]>;
let ordenEscritura: string[];

beforeAll(async () => {
  temporal = fs.mkdtempSync(path.join(os.tmpdir(), "riesgoscore-esquema-"));
  fs.mkdirSync(path.join(temporal, "config"), { recursive: true });
  fs.mkdirSync(path.join(temporal, "data"), { recursive: true });
  fs.copyFileSync(path.join(origen, "config", "parametros.json"), path.join(temporal, "config", "parametros.json"));
  fs.cpSync(path.join(origen, "ml", "artifacts"), path.join(temporal, "ml", "artifacts"), { recursive: true });
  process.chdir(temporal);
  process.env.DEMO_PASSWORD = "prueba-esquema-123";
  vi.resetModules();
  const store = await import("@/lib/db/store");
  const cartera = await import("@/lib/generador/cartera");
  const puesta = await import("@/lib/generador/ponerAlDia");
  await store.asegurarInicializado();
  await cartera.generarCorrida({ n_clientes: 50, semilla: 40129, admin_id: "admin-prueba" });
  await puesta.ponerAlDia();
  base = (await store.leerBase()) as unknown as Record<string, Record<string, unknown>[]>;
  ordenEscritura = store.ORDEN_ESCRITURA;

  // Tablas que el generador no llena: filas con TODOS los campos de su interfaz
  // (TypeScript obliga a que estén completas, así cubren las rutas de la app).
  const recordatorio: Required<Recordatorio> = {
    id: "r1", cuota_id: "c1", analista_id: "u1", fecha: "2026-11-29", canal: "app",
    mensaje: "Recuerda tu cuota", leido: false, created_at: "2026-11-29T15:00:00.000Z",
  };
  const notificacion: Required<Notificacion> = {
    id: "n1", usuario_id: "u1", tipo: "pago", texto: "Pago registrado", leido: false,
    created_at: "2026-11-29T15:00:00.000Z",
  };
  const opinion: Required<OpinionIA> = {
    id: "o1", entidad_id: "s1", entidad_tipo: "solicitud", proveedor: "openrouter", modelo: "m",
    veredicto: "paga", prob: 0.2, confianza: "media", factores: ["a"], explicacion: "x",
    coincide_con_ml: true, latencia_ms: 120, error: "", fecha: "2026-11-29", created_at: "2026-11-29T15:00:00.000Z",
  };
  base.recordatorios.push(recordatorio as unknown as Record<string, unknown>);
  base.notificaciones.push(notificacion as unknown as Record<string, unknown>);
  base.opiniones_ia.push(opinion as unknown as Record<string, unknown>);
}, 120_000);

afterAll(() => {
  process.chdir(origen);
  fs.rmSync(temporal, { recursive: true, force: true });
});

describe("esquema Supabase = modelo de la app (H-01)", () => {
  it("existe una tabla SQL por cada tabla que guarda el servidor", () => {
    const sql = columnasSQL();
    for (const tabla of ordenEscritura) expect(sql.has(tabla), `falta la tabla ${tabla}`).toBe(true);
  });

  it("toda columna que escribe el código existe en SQL", () => {
    const sql = columnasSQL();
    for (const tabla of ordenEscritura) {
      const nombres = new Set(sql.get(tabla)!.map((c) => c.nombre));
      const faltan = new Set<string>();
      for (const fila of base[tabla]) for (const k of Object.keys(fila)) if (!nombres.has(k)) faltan.add(k);
      expect([...faltan], `columnas inexistentes en ${tabla}`).toEqual([]);
    }
  });

  it("ninguna fila deja vacía una columna obligatoria", () => {
    const sql = columnasSQL();
    for (const tabla of ordenEscritura) {
      const obligatorias = sql.get(tabla)!.filter((c) => c.obligatoria).map((c) => c.nombre);
      for (const fila of base[tabla]) {
        for (const c of obligatorias) {
          expect(fila[c] !== undefined && fila[c] !== null, `${tabla}.${c} vacío en ${String(fila.id)}`).toBe(true);
        }
      }
    }
  });

  it("los ids son texto y estado_sistema usa la clave fija 'estado-unico'", () => {
    for (const tabla of ordenEscritura) for (const fila of base[tabla]) expect(typeof fila.id).toBe("string");
    expect(base.estado_sistema.map((e) => e.id)).toEqual(["estado-unico"]);
  });
});
