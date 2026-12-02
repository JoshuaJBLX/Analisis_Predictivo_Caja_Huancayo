/** Auditoría A12 (H-37) · Panel de administración: historial de corridas, tamaño aproximado de
 *  la base y bitácora filtrada por acción, como pide el plan maestro (§6). */
import { describe, expect, it } from "vitest";
import type { Database } from "@/lib/types";
import { bitacoraFiltrada, historialCorridas, LIMITE_BITACORA, tamanoAproximadoMb } from "@/lib/vistas/admin";
import { estimarFilas } from "@/lib/generador/cartera";

function base(): Database {
  const vacia = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `x${i}` }));
  const bitacora = Array.from({ length: 30 }, (_, i) => ({
    id: `b${i}`, usuario_id: "u", accion: i % 3 === 0 ? "generar_corrida" : i % 3 === 1 ? "recordatorio" : "exportar_powerbi",
    entidad: "e", detalle: `evento ${i}`, fecha: "", created_at: `2026-12-01T10:${String(i).padStart(2, "0")}:00.000Z`,
  }));
  const corridas = Array.from({ length: 12 }, (_, i) => ({
    id: `c${i}`, admin_id: "a", n_clientes: 50 + i, semilla: 40129 + i, pi_objetivo: 0.15, fecha: "2026-12-01",
    duracion_ms: 1000 + i, conteos: { cuotas: 100 * i }, estado: "completada" as const, created_at: `2026-11-${String(10 + i).padStart(2, "0")}T00:00:00.000Z`,
  }));
  return {
    clientes: vacia(10), billeteras: vacia(10), movimientos: vacia(880), solicitudes: vacia(14), prestamos: vacia(14),
    cuotas: vacia(670), kpi_diario: vacia(5), bitacora, corridas_generador: corridas,
  } as unknown as Database;
}

describe("A12 · panel de administración (H-37)", () => {
  it("el historial muestra las 10 corridas más recientes, de la última a la primera", () => {
    const h = historialCorridas(base());
    expect(h).toHaveLength(10);
    expect(h[0].id).toBe("c11");
    expect(h.at(-1)!.id).toBe("c2");
  });

  it("el tamaño aproximado usa el mismo cálculo que el aviso del generador", () => {
    const db = base();
    const filas = 10 + 10 + 880 + 14 + 14 + 670 + 5;
    expect(tamanoAproximadoMb(db)).toBe(estimarFilas(0, filas).mbBaseDespues);
    expect(tamanoAproximadoMb(db)).toBeGreaterThan(12); // incluye los ≈ 12 MB fijos del proyecto
  });

  it("la bitácora se filtra por acción, más reciente primero, con tope de 20", () => {
    const db = base();
    const todas = bitacoraFiltrada(db, {});
    expect(todas.total).toBe(30);
    expect(todas.filas).toHaveLength(LIMITE_BITACORA);
    expect(todas.filas[0].id).toBe("b29");
    expect(todas.acciones).toEqual(["exportar_powerbi", "generar_corrida", "recordatorio"]);
    const solo = bitacoraFiltrada(db, { accion: "recordatorio" });
    expect(solo.accion).toBe("recordatorio");
    expect(solo.total).toBe(10);
    expect(solo.filas.every((b) => b.accion === "recordatorio")).toBe(true);
  });

  it("una acción inventada en la URL se ignora", () => {
    const r = bitacoraFiltrada(base(), { accion: "<script>" });
    expect(r.accion).toBe("");
    expect(r.total).toBe(30);
  });
});
