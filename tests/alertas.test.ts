/** Alertas de cobranza preventiva (plan 5.5; auditoría A2, H-36). */
import { describe, expect, it } from "vitest";
import { calcularAlertas, nivelDe, puntosAlerta } from "@/lib/alertas";
import type { Cuota, Database, Prestamo } from "@/lib/types";

const HOY = "2026-11-29";

function base(): Database {
  return {
    usuarios_locales: [], perfiles: [], clientes: [], billeteras: [], movimientos: [],
    productos: [], solicitudes: [], prestamos: [], cuotas: [], recordatorios: [],
    notificaciones: [], opiniones_ia: [], corridas_generador: [], estado_sistema: [],
    modelos: [], bitacora: [], kpi_diario: [],
  };
}

function cliente(db: Database, id: string, banda: "Bajo" | "Medio" | "Alto", saldo: number, destino: "pagador" | "moroso" = "pagador") {
  db.clientes.push({ id, codigo: `CLI-${id}`, nombres: id, apellidos: "Prueba" } as Database["clientes"][number]);
  db.billeteras.push({ id: `b-${id}`, cliente_id: id, saldo } as Database["billeteras"][number]);
  db.prestamos.push({ id: `p-${id}`, cliente_id: id, banda, destino_latente: destino, fecha_desembolso: "2026-01-01" } as Prestamo);
}

function cuota(id: string, prestamo: string, venc: string, estado: Cuota["estado"] = "pendiente", monto = 100): Cuota {
  return { id, prestamo_id: prestamo, numero: 1, fecha_vencimiento: venc, monto, capital: monto, estado } as Cuota;
}

describe("alertas de cuotas (≤ 7 días)", () => {
  it("la regla suma banda, atrasos, cobertura y días para vencer", () => {
    expect(puntosAlerta({ banda: "Bajo", atrasos: 0, tieneVencida: false, cobertura: 5, dias: 6 })).toBe(0);
    expect(puntosAlerta({ banda: "Alto", atrasos: 3, tieneVencida: true, cobertura: 0.5, dias: 1 })).toBe(4 + 2 + 2 + 3 + 1);
    expect(nivelDe(6)).toBe("Alto");
    expect(nivelDe(3)).toBe("Medio");
    expect(nivelDe(2)).toBe("Bajo");
  });

  it("solo incluye cuotas pendientes entre hoy y hoy + 7, ordenadas por riesgo", () => {
    const db = base();
    cliente(db, "sano", "Bajo", 1000);
    cliente(db, "riesgo", "Alto", 20);
    db.cuotas.push(
      cuota("c-sano", "p-sano", "2026-12-03"),
      cuota("c-riesgo", "p-riesgo", "2026-12-05"),
      cuota("fuera", "p-sano", "2026-12-20"),
      cuota("pasada", "p-sano", "2026-11-20"),
      cuota("vieja", "p-riesgo", "2026-10-01", "vencida"),
    );
    const alertas = calcularAlertas(db, HOY);
    expect(alertas.map((a) => a.cuota_id)).toEqual(["c-riesgo", "c-sano"]);
    expect(alertas[0]).toMatchObject({ nivel: "Alto", accion: "Revisar reprogramación", tiene_vencida: true });
    expect(alertas[1]).toMatchObject({ nivel: "Bajo", accion: "Enviar recordatorio", dias_para_vencer: 4 });
  });

  it("no usa destino_latente (la variable secreta de la simulación)", () => {
    const a = base();
    const b = base();
    cliente(a, "x", "Medio", 150, "pagador");
    cliente(b, "x", "Medio", 150, "moroso");
    a.cuotas.push(cuota("c", "p-x", "2026-12-01"));
    b.cuotas.push(cuota("c", "p-x", "2026-12-01"));
    expect(calcularAlertas(a, HOY)).toEqual(calcularAlertas(b, HOY));
  });
});
