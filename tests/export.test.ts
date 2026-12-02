import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { exportarEstrella } from "@/lib/export/estrella";
import type { Cliente, Cuota, Database, KpiDiario, Movimiento, Prestamo, Producto, Solicitud } from "@/lib/types";

function base(): Database {
  return {
    usuarios_locales: [], perfiles: [], clientes: [], billeteras: [], movimientos: [],
    productos: [], solicitudes: [], prestamos: [], cuotas: [], recordatorios: [],
    notificaciones: [], opiniones_ia: [], corridas_generador: [], estado_sistema: [],
    modelos: [], bitacora: [], kpi_diario: [],
  };
}

function escenario(): Database {
  const db = base();
  db.clientes.push({ id: "c1", codigo: "CLI-000001", region: "Junín", origen: "generado",
    fecha_registro: "2025-01-01", segmento: "S3 · Adultos con créditos pequeños",
    edad: 35, anios_residencia: "1 a 4 años", vivienda: "Gratuita" } as Cliente);
  db.billeteras.push({ id: "b1", cliente_id: "c1", saldo: 100, moneda: "PEN",
    actualizado_al: "2025-01-01T00:00:00.000Z", created_at: "2025-01-01T00:00:00.000Z" });
  db.productos.push({ id: "p1", codigo: "CONSUMO", nombre: "Consumo", tipo_sbs: "Consumo",
    tea_min: 0.1335, tea_max: 1.1413, origen: "real" } as Producto);
  db.solicitudes.push({ id: "s1", cliente_id: "c1", producto_id: "p1", monto: 1000,
    plazo_meses: 6, frecuencia: "Mensual", banda: "Bajo",
    segmento: "S3 · Adultos con créditos pequeños", estado: "aprobada",
    prob_riesgo_bruta: 0.1, prob_calibrada: 0.02, created_at: "2025-01-01T15:00:00.000Z" } as Solicitud);
  db.prestamos.push({ id: "pr1", cliente_id: "c1", solicitud_id: "s1", producto_id: "p1",
    monto: 1000, tea: 0.36, plazo_meses: 6, frecuencia: "Mensual", n_cuotas: 6,
    fecha_desembolso: "2025-01-01", estado: "vigente", banda: "Bajo",
    segmento: "S3 · Adultos con créditos pequeños" } as Prestamo);
  db.cuotas.push({ id: "q1", prestamo_id: "pr1", numero: 1, fecha_vencimiento: "2025-01-31",
    capital: 150, interes: 30, monto: 180, monto_pagado: 180, estado: "pagada", dias_atraso: 0 } as Cuota);
  db.cuotas.push({ id: "q2", prestamo_id: "pr1", numero: 2, fecha_vencimiento: "2025-03-02",
    capital: 155, interes: 25, monto: 180, monto_pagado: 0, estado: "pendiente", dias_atraso: 0 } as Cuota);
  db.movimientos.push({ id: "m1", billetera_id: "b1", fecha: "2025-01-01", tipo: "desembolso",
    monto: 1000, medio: "automático", saldo_resultante: 1000 } as Movimiento);
  db.kpi_diario.push({ id: "kpi-2025-01-01", fecha: "2025-01-01", mora_simulada: 0,
    saldo_vigente: 850, saldo_atrasado: 0, cuotas_exigibles: 1, cuotas_vencidas: 0,
    cuotas_pagadas_tiempo: 1, cuotas_en_riesgo: 0, recordatorios: 0,
    pagos_tras_recordatorio: 0, created_at: "2025-01-01T00:00:00.000Z" } as KpiDiario);
  return db;
}

describe("exportación OLAP para Power BI", () => {
  it("genera un ZIP con 5 hechos, 8 dimensiones y el README", async () => {
    const resultado = await exportarEstrella(escenario());
    const zip = await JSZip.loadAsync(resultado.buffer);
    const archivos = Object.keys(zip.files).filter((nombre) => !zip.files[nombre].dir);
    expect(archivos).toHaveLength(14);
    expect(archivos).toContain("LEEME.txt");
    const cuotas = await zip.file("fact_cuotas.csv")!.async("string");
    const lineas = cuotas.trim().split("\n");
    expect(lineas[0]).toContain("cuota_id");
    expect(lineas).toHaveLength(3);
    const fechas = await zip.file("dim_fecha.csv")!.async("string");
    expect(fechas.trim().split("\n").length).toBeGreaterThan(690);
    expect(resultado.filas["fact_prestamos.csv"]).toBe(1);
  });

  it("rechaza claves duplicadas o huérfanas", async () => {
    const duplicado = structuredClone(escenario());
    duplicado.cuotas.push({ ...duplicado.cuotas[0] });
    await expect(exportarEstrella(duplicado)).rejects.toThrow(/duplicada/);

    const huesped = escenario();
    huesped.prestamos[0].cliente_id = "inexistente";
    await expect(exportarEstrella(huesped)).rejects.toThrow(/llave foránea/);
  });
});
