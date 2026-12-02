/** Capa de datos: lógica pura de Supabase (H-01, H-03) y relectura en modo local (H-29). */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { calcularCambios, normalizarFila, ORDEN_ESCRITURA } from "@/lib/db/store";
import type { Database } from "@/lib/types";

describe("modo local con varias copias del módulo (H-29)", () => {
  it("una copia ve lo que guardó otra (las páginas ven lo que guardan las rutas)", async () => {
    const origen = process.cwd();
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "riesgoscore-local-"));
    fs.mkdirSync(path.join(tmp, "config"), { recursive: true });
    fs.copyFileSync(path.join(origen, "config", "parametros.json"), path.join(tmp, "config", "parametros.json"));
    process.chdir(tmp);
    try {
      vi.resetModules();
      const pagina = await import("@/lib/db/store");
      expect((await pagina.leerBase()).notificaciones).toHaveLength(0); // la "página" ya tiene su copia
      vi.resetModules();
      const ruta = await import("@/lib/db/store");
      await ruta.mutarBase((db) => {
        db.notificaciones.push({ id: "n1", usuario_id: "u", tipo: "pago", texto: "x", leido: false, created_at: "t" });
      });
      expect((await pagina.leerBase()).notificaciones.map((n) => n.id)).toEqual(["n1"]);
    } finally {
      process.chdir(origen);
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

function vacia(): Database {
  return {
    usuarios_locales: [], perfiles: [], clientes: [], billeteras: [], movimientos: [],
    productos: [], solicitudes: [], prestamos: [], cuotas: [], recordatorios: [],
    notificaciones: [], opiniones_ia: [], corridas_generador: [], estado_sistema: [],
    modelos: [], bitacora: [], kpi_diario: [],
  };
}

describe("normalizarFila", () => {
  it("quita orden_fila y los null de columnas opcionales", () => {
    expect(normalizarFila("cuotas", { id: "c1", fecha_pago: null, monto: 10, orden_fila: 7 }))
      .toEqual({ id: "c1", monto: 10 });
  });

  it("devuelve las marcas de tiempo en el mismo formato ISO que escribe el código", () => {
    expect(normalizarFila("clientes", {
      id: "c1", created_at: "2026-11-30T02:19:16.71+00:00", fecha_registro: "2025-03-28",
    })).toEqual({ id: "c1", created_at: "2026-11-30T02:19:16.710Z", fecha_registro: "2025-03-28" });
  });

  it("conserva los null que el código usa a propósito", () => {
    expect(normalizarFila("opiniones_ia", { id: "o1", prob: null, coincide_con_ml: null, error: null }))
      .toEqual({ id: "o1", prob: null, coincide_con_ml: null });
  });
});

describe("calcularCambios", () => {
  it("solo envía filas nuevas o modificadas, en orden de dependencias", () => {
    const antes = vacia();
    antes.notificaciones.push({ id: "n1", usuario_id: "u", tipo: "pago", texto: "a", leido: false, created_at: "t" });
    const despues = structuredClone(antes);
    despues.notificaciones[0].leido = true;
    despues.movimientos.push({
      id: "m1", billetera_id: "b1", fecha: "2026-01-01", tipo: "recarga", monto: 5, medio: "cajero",
      saldo_resultante: 5, created_at: "t",
    });
    despues.clientes.push({ id: "c1" } as Database["clientes"][number]);
    const cambios = calcularCambios(antes, despues);
    expect(cambios.map((c) => c.tabla)).toEqual(["clientes", "movimientos", "notificaciones"]);
    expect(cambios.find((c) => c.tabla === "notificaciones")!.filas[0].leido).toBe(true);
    const posiciones = cambios.map((c) => ORDEN_ESCRITURA.indexOf(c.tabla));
    expect([...posiciones].sort((a, b) => a - b)).toEqual(posiciones);
  });

  it("no envía nada si no hubo cambios", () => {
    const antes = vacia();
    antes.kpi_diario.push({
      id: "kpi-1", fecha: "2026-01-01", mora_simulada: 1, saldo_vigente: 1, saldo_atrasado: 0,
      cuotas_exigibles: 1, cuotas_vencidas: 0, cuotas_pagadas_tiempo: 1, cuotas_en_riesgo: 0,
      recordatorios: 0, pagos_tras_recordatorio: 0, created_at: "t",
    });
    expect(calcularCambios(antes, structuredClone(antes))).toEqual([]);
  });

  it("envía null cuando el código borra un campo opcional (no queda el valor viejo en Postgres)", () => {
    const antes = vacia();
    antes.estado_sistema.push({
      id: "estado-unico", ultima_fecha_procesada: "2026-01-01", lock: true,
      lock_adquirido_en: "2026-01-01T00:00:00.000Z", version_modelo_activo: "v1", created_at: "t",
    });
    const despues = structuredClone(antes);
    despues.estado_sistema[0].lock = false;
    despues.estado_sistema[0].lock_adquirido_en = undefined;
    const [cambio] = calcularCambios(antes, despues);
    expect(cambio.filas[0]).toMatchObject({ lock: false, lock_adquirido_en: null });
  });

  it("nunca escribe usuarios_locales (solo existen en el modo local)", () => {
    const despues = vacia();
    despues.usuarios_locales.push({ id: "u", email: "a@b.c", password_hash: "h", rol: "cliente", nombre: "x", created_at: "t" });
    expect(calcularCambios(vacia(), despues)).toEqual([]);
  });
});
