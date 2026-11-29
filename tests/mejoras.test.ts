import { SignJWT } from "jose";
import JSZip from "jszip";
import { afterEach, describe, expect, it } from "vitest";
import { bandaDe } from "@/lib/ml/artifacts";
import { crearPrng, mezclar } from "@/lib/generador/prng";
import { exportarEstrella } from "@/lib/export/estrella";
import { firmarSesion, verificarSesion } from "@/lib/seguridad";
import type { Cliente, Database, OpinionIA, Producto, Solicitud } from "@/lib/types";

const secretoOriginal = process.env.AUTH_SECRET;
afterEach(() => {
  if (secretoOriginal === undefined) delete process.env.AUTH_SECRET;
  else process.env.AUTH_SECRET = secretoOriginal;
});

describe("correcciones de consistencia", () => {
  it("usa bandas con límites inclusivos ≤ 0,15 y ≤ 0,50", () => {
    expect(bandaDe(0.15)).toBe("Bajo");
    expect(bandaDe(0.150001)).toBe("Medio");
    expect(bandaDe(0.5)).toBe("Medio");
    expect(bandaDe(0.500001)).toBe("Alto");
  });

  it("Fisher-Yates es determinista y conserva todos los elementos", () => {
    const a = mezclar(crearPrng(40129), [1, 2, 3, 4, 5, 6, 7, 8]);
    const b = mezclar(crearPrng(40129), [1, 2, 3, 4, 5, 6, 7, 8]);
    expect(a).toEqual(b);
    expect([...a].sort((x, y) => x - y)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});

describe("seguridad de sesiones", () => {
  it("se niega a firmar sin AUTH_SECRET seguro", async () => {
    delete process.env.AUTH_SECRET;
    await expect(firmarSesion({ user_id: "u", email: "a@b.c", rol: "admin", nombre: "A" }))
      .rejects.toThrow(/AUTH_SECRET/);
  });

  it("rechaza tokens con un rol no reconocido", async () => {
    process.env.AUTH_SECRET = "x".repeat(48);
    const token = await new SignJWT({ user_id: "u", email: "a@b.c", rol: "superadmin", nombre: "A" })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode(process.env.AUTH_SECRET));
    expect(await verificarSesion(token)).toBeNull();
  });

  it("acepta una sesión válida firmada con el secreto configurado", async () => {
    process.env.AUTH_SECRET = "y".repeat(48);
    const token = await firmarSesion({ user_id: "u", email: "a@b.c", rol: "cliente", nombre: "A" });
    expect(await verificarSesion(token)).toMatchObject({ rol: "cliente", user_id: "u" });
  });
});

function baseExportacion(): Database {
  return {
    usuarios_locales: [], perfiles: [], clientes: [], billeteras: [], movimientos: [],
    productos: [], solicitudes: [], prestamos: [], cuotas: [], recordatorios: [],
    notificaciones: [], opiniones_ia: [], corridas_generador: [], estado_sistema: [],
    modelos: [], bitacora: [], kpi_diario: [],
  };
}

function escenario(): Database {
  const db = baseExportacion();
  db.clientes.push({ id: "c1", codigo: "CLI-000001", region: "Junín", origen: "generado",
    fecha_registro: "2025-01-01", segmento: "S3 · Adultos con créditos pequeños",
    edad: 35, anios_residencia: "1 a 4 años", vivienda: "Gratuita" } as Cliente);
  db.productos.push({ id: "p1", codigo: "CONSUMO", nombre: "Consumo", tipo_sbs: "Consumo",
    tea_min: 0.1335, tea_max: 1.1413, origen: "real" } as Producto);
  db.solicitudes.push({ id: "s1", cliente_id: "c1", producto_id: "p1", monto: 1000,
    plazo_meses: 6, frecuencia: "Mensual", banda: "Bajo",
    segmento: "S3 · Adultos con créditos pequeños", estado: "aprobada",
    prob_riesgo_bruta: 0.1, prob_calibrada: 0.02, created_at: "2025-01-01T00:00:00.000Z" } as Solicitud);
  db.solicitudes.push({ id: "s2", cliente_id: "c1", producto_id: "p1", monto: 1200,
    plazo_meses: 6, frecuencia: "Mensual", banda: "Medio",
    segmento: "S3 · Adultos con créditos pequeños", estado: "pendiente",
    prob_riesgo_bruta: 0.3, prob_calibrada: 0.2, created_at: "2025-01-02T00:00:00.000Z" } as Solicitud);
  db.opiniones_ia.push({ id: "o1", entidad_id: "s1", entidad_tipo: "solicitud",
    veredicto: "paga", coincide_con_ml: true, created_at: "2025-01-02T00:00:00.000Z" } as OpinionIA);
  db.opiniones_ia.push({ id: "o2", entidad_id: "s2", entidad_tipo: "solicitud",
    veredicto: "no_paga", coincide_con_ml: false, created_at: "2025-01-03T00:00:00.000Z" } as OpinionIA);
  return db;
}

describe("exportación endurecida", () => {
  it("codifica coincide_llm como tri-estado y escapa fórmulas", async () => {
    const db = escenario();
    db.clientes.push({ ...db.clientes[0], id: "c2", codigo: "=HALO()" } as Cliente);
    const resultado = await exportarEstrella(db);
    const zip = await JSZip.loadAsync(resultado.buffer);
    const solicitudes = await zip.file("fact_solicitudes.csv")!.async("string");
    expect(solicitudes).toContain("coincide_llm");
    expect(solicitudes).toContain(",1");
    expect(solicitudes).toContain(",0");
    const clientes = await zip.file("dim_cliente.csv")!.async("string");
    expect(clientes).toContain("'=HALO()");
    expect(resultado.filas["fact_solicitudes.csv"]).toBe(2);
  });

  it("rechaza FK huérfana en cualquier hecho, no solo en préstamos", async () => {
    const db = escenario();
    db.solicitudes[0].producto_id = "inexistente";
    await expect(exportarEstrella(db)).rejects.toThrow(/fact_solicitudes\.producto_id/);
  });
});
