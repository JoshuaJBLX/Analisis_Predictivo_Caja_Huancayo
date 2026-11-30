import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { fechaLimaDe, obtenerParametros, sumarDias } from "@/lib/config";

const crudo = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), "config", "parametros.json"), "utf8"),
) as Record<string, unknown>;

function revisarOrigen(objeto: unknown, ruta: string): void {
  if (Array.isArray(objeto)) {
    objeto.forEach((valor, i) => revisarOrigen(valor, `${ruta}[${i}]`));
    return;
  }
  if (!objeto || typeof objeto !== "object") return;
  const nodo = objeto as Record<string, unknown>;
  if ("valor" in nodo) {
    const valor = nodo.valor;
    const esNumero = typeof valor === "number" ||
      (Array.isArray(valor) && valor.every((v) => typeof v === "number"));
    if (esNumero) {
      expect(["real", "supuesto"], `${ruta}.origen`).toContain(String(nodo.origen));
      if (nodo.origen === "real") expect(nodo.fuente, `${ruta}.fuente`).toBeTruthy();
      else expect(nodo.justificacion, `${ruta}.justificacion`).toBeTruthy();
    }
  }
  for (const [clave, valor] of Object.entries(nodo)) revisarOrigen(valor, `${ruta}.${clave}`);
}

describe("config/parametros.json", () => {
  it("todo número lleva origen y su fuente o justificación", () => {
    revisarOrigen(crudo, "parametros");
  });

  it("la mezcla de los cuatro productos del generador suma 100 %", () => {
    const parametros = obtenerParametros();
    expect(parametros.productos).toHaveLength(4);
    const suma = parametros.productos.reduce((total, p) => total + p.mezcla_pct, 0);
    expect(suma).toBeCloseTo(100, 6);
  });

  it("traduce TEA, calibración y frecuencias sin perder trazabilidad", () => {
    const parametros = obtenerParametros();
    const pequena = parametros.productos.find((p) => p.id === "pequena_empresa");
    expect(pequena?.tea_min).toBeCloseTo(0.2682, 6);
    expect(pequena?.tea_max).toBeCloseTo(1.1413, 6);
    expect(pequena?.origen).toBe("supuesto");
    expect(pequena?.fuente).toContain("Tarifario");
    expect(parametros.calibration.pi_origen).toBeCloseTo(0.30, 6);
    expect(parametros.calibration.pi_objetivo).toBeCloseTo(0.044, 6);
    expect(parametros.frecuencias.map((f) => f.codigo)).toEqual(["Mensual", "Quincenal", "Semanal", "Diaria"]);
    expect(parametros.simulacion.atraso_corto_por_frecuencia.Diaria).toBeCloseTo(0.002, 6);
    expect(parametros.simulacion.efecto_recordatorio).toBeCloseTo(0.15, 6);
  });

  it("sumaDias respeta fines de mes, año bisiesto y zona sin desplazarse", () => {
    expect(sumarDias("2025-01-31", 1)).toBe("2025-02-01");
    expect(sumarDias("2024-02-28", 1)).toBe("2024-02-29");
    expect(sumarDias("2025-12-31", 1)).toBe("2026-01-01");
    expect(sumarDias("2025-06-15", -15)).toBe("2025-05-31");
  });

  it("fechaLimaDe da el día de Lima, no el de UTC (después de las 7 p. m. en Lima)", () => {
    // 2026-11-30 02:00 UTC = 2026-11-29 21:00 en Lima.
    expect(fechaLimaDe("2026-11-30T02:00:00.000Z")).toBe("2026-11-29");
    expect(fechaLimaDe("2026-11-30T05:00:00.000Z")).toBe("2026-11-30");
    expect(fechaLimaDe("2026-01-01T04:59:59.000Z")).toBe("2025-12-31");
  });
});
