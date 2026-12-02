/** Prueba de integración contra un proyecto Supabase REAL (auditoría A1: H-01, H-03, H-04, H-05).
 *
 *  NO corre con `npm test` normal. Para ejecutarla (escribe en la base configurada):
 *    $env:RS_PRUEBA_SUPABASE = "1"; npx vitest run tests/supabase.integracion.test.ts
 *  Lee las claves de .env.supabase.local y DEMO_PASSWORD de .env.local (no las imprime).
 *
 *  Simula DOS copias del servidor (como en Vercel) importando el módulo de datos dos veces. */
import fs from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";

const activa = process.env.RS_PRUEBA_SUPABASE === "1";

function cargarEnv(archivo: string): void {
  const ruta = path.join(process.cwd(), archivo);
  if (!fs.existsSync(ruta)) return;
  for (const linea of fs.readFileSync(ruta, "utf8").split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(linea.trim());
    if (m && m[2]) process.env[m[1]] = m[2];
  }
}

type Store = typeof import("@/lib/db/store");

async function nuevaInstancia(): Promise<Store> {
  vi.resetModules();
  return import("@/lib/db/store");
}

describe.skipIf(!activa)("Supabase real · espejo del modelo, paginación y bloqueo", () => {
  let a: Store;

  beforeAll(async () => {
    cargarEnv(".env.local");
    cargarEnv(".env.supabase.local");
    delete process.env.VERCEL;
    a = await nuevaInstancia();
    expect(a.modoSupabase).toBe(true);
    await a.asegurarInicializado();
    const base = await a.leerBase();
    if (base.clientes.length === 0) {
      const cartera = await import("@/lib/generador/cartera");
      await cartera.generarCorrida({ n_clientes: 50, semilla: 40129, admin_id: "auditoria-a1" });
    }
    const puesta = await import("@/lib/generador/ponerAlDia");
    await puesta.ponerAlDia();
  }, 300_000);

  it("guarda y relee la cartera completa: otra instancia ve exactamente lo mismo (H-01, H-03)", async () => {
    const enA = await a.leerBase();
    const b = await nuevaInstancia();
    const enB = await b.leerBase();
    for (const tabla of a.ORDEN_ESCRITURA) {
      expect(enB[tabla].length, `filas de ${tabla}`).toBe(enA[tabla].length);
    }
    // Más de 1 000 filas: sin paginación solo se habrían leído 1 000.
    expect(enB.movimientos.length).toBeGreaterThan(1000);
    expect(enB.cuotas.length).toBeGreaterThan(1000);
    // Mismo contenido y mismo orden (se compara como JSON, que ignora `undefined`).
    for (const tabla of ["clientes", "billeteras", "prestamos", "cuotas", "kpi_diario"] as const) {
      expect(JSON.parse(JSON.stringify(enB[tabla])), `contenido de ${tabla}`)
        .toEqual(JSON.parse(JSON.stringify(enA[tabla])));
    }
  }, 120_000);

  it("crea las 3 cuentas demo en Supabase Auth y vincula al cliente demo (H-05)", async () => {
    const db = await a.leerBase();
    for (const [email, rol] of a.CUENTAS_DEMO) {
      const perfil = db.perfiles.find((p) => p.email === email);
      expect(perfil?.rol, email).toBe(rol);
    }
    const cliente = db.perfiles.find((p) => p.email === "cliente@demo.local");
    expect(cliente?.cliente_id && db.clientes.some((c) => c.id === cliente.cliente_id)).toBe(true);
  }, 60_000);

  it("dos instancias escribiendo a la vez no pierden cambios (H-04)", async () => {
    const idPrueba = `prueba-concurrencia-${Date.now()}`;
    await a.mutarBase((db) => {
      db.notificaciones.push({
        id: idPrueba, usuario_id: "auditoria", tipo: "prueba", texto: "0", leido: true,
        created_at: new Date().toISOString(),
      });
    });
    const b = await nuevaInstancia();
    const sumar = (s: Store) => s.mutarBase((db) => {
      const n = db.notificaciones.find((x) => x.id === idPrueba)!;
      n.texto = String(Number(n.texto) + 1);
    });
    await Promise.all([...Array(5)].flatMap(() => [sumar(a), sumar(b)]));
    const c = await nuevaInstancia();
    const final = (await c.leerBase()).notificaciones.find((x) => x.id === idPrueba);
    expect(final?.texto).toBe("10");
    // Limpieza de la fila de prueba (creada por esta misma prueba).
    await c.clienteSupabase!.from("notificaciones").delete().eq("id", idPrueba);
  }, 180_000);

  it("la puesta al día es idempotente entre instancias", async () => {
    const puesta = await import("@/lib/generador/ponerAlDia");
    const r = await puesta.ponerAlDia();
    expect(r.procesados).toBe(0);
  }, 60_000);
});
