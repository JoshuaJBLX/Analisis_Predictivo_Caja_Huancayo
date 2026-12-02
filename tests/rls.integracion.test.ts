/** Auditoría A5 (H-09) · Prueba AUTOMÁTICA de RLS con los 3 roles contra el Supabase REAL.
 *
 *  NO corre con `npm test` normal. Para ejecutarla (solo LEE; las escrituras que intenta deben
 *  ser rechazadas por permisos, así que no cambia datos):
 *    $env:RS_PRUEBA_SUPABASE = "1"; npx vitest run tests/rls.integracion.test.ts
 *  Usa la clave PÚBLICA (la misma que tendría un navegador) y las cuentas demo; la contraseña sale
 *  de DEMO_PASSWORD en .env.local y no se imprime. Reemplaza las pruebas manuales de
 *  docs/RLS_PRUEBAS.md. */
import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";

const activa = process.env.RS_PRUEBA_SUPABASE === "1";

function cargarEnv(archivo: string): void {
  const ruta = path.join(process.cwd(), archivo);
  if (!fs.existsSync(ruta)) return;
  for (const linea of fs.readFileSync(ruta, "utf8").split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(linea.trim());
    if (m && m[2]) process.env[m[1]] = m[2];
  }
}

function nuevoCliente(): SupabaseClient {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function entrar(email: string): Promise<SupabaseClient> {
  const sb = nuevoCliente();
  const { error } = await sb.auth.signInWithPassword({ email, password: process.env.DEMO_PASSWORD! });
  if (error) throw new Error(`No se pudo entrar como ${email}: ${error.message}`);
  return sb;
}

/** Cuenta filas visibles (sin traerlas todas). Se pide solo "id": en préstamos, "*" incluye
 *  destino_latente, que está prohibido para todos los usuarios (solo lo ve el servidor). */
async function contar(sb: SupabaseClient, tabla: string): Promise<number> {
  const { count, error } = await sb.from(tabla).select("id", { count: "exact", head: true });
  if (error) return -1; // sin permiso de lectura sobre la tabla
  return count ?? 0;
}

/** Toda escritura directa con la clave pública debe fallar: solo el servidor escribe. */
async function escrituraRechazada(promesa: PromiseLike<{ error: unknown; data: unknown }>): Promise<boolean> {
  const { error, data } = await promesa;
  return Boolean(error) || (Array.isArray(data) && data.length === 0);
}

const TABLAS_PERSONAL = ["kpi_diario", "modelos", "estado_sistema", "corridas_generador", "opiniones_ia"];
const TABLAS_CARTERA = ["clientes", "billeteras", "solicitudes", "prestamos", "cuotas", "movimientos"];

describe.skipIf(!activa)("RLS en Supabase real · 3 roles + anónimo (H-09)", () => {
  let cliente: SupabaseClient;
  let analista: SupabaseClient;
  let admin: SupabaseClient;
  let anonimo: SupabaseClient;
  let miClienteId = "";
  let otroClienteId = "";
  let totalClientes = 0;

  beforeAll(async () => {
    cargarEnv(".env.local");
    cargarEnv(".env.supabase.local");
    expect(process.env.DEMO_PASSWORD, "falta DEMO_PASSWORD en .env.local").toBeTruthy();
    cliente = await entrar("cliente@demo.local");
    analista = await entrar("analista@demo.local");
    admin = await entrar("admin@demo.local");
    anonimo = nuevoCliente();
    const { data: perfil } = await cliente.from("perfiles").select("cliente_id").single();
    miClienteId = String(perfil?.cliente_id ?? "");
    const { data: otros } = await analista.from("clientes").select("id").neq("id", miClienteId).limit(1);
    otroClienteId = String(otros?.[0]?.id ?? "");
    totalClientes = await contar(analista, "clientes");
  }, 60_000);

  describe("cliente", () => {
    it("solo ve su propio cliente, billetera, préstamos, cuotas, solicitudes y movimientos", async () => {
      expect(miClienteId, "la cuenta demo cliente no está vinculada a un cliente").not.toBe("");
      const { data: clientes } = await cliente.from("clientes").select("id");
      expect(clientes?.map((c) => c.id)).toEqual([miClienteId]);
      const { data: billeteras } = await cliente.from("billeteras").select("cliente_id");
      expect(billeteras?.every((b) => b.cliente_id === miClienteId)).toBe(true);
      const { data: prestamos } = await cliente.from("prestamos").select("id, cliente_id");
      expect(prestamos?.length).toBeGreaterThan(0);
      expect(prestamos?.every((p) => p.cliente_id === miClienteId)).toBe(true);
      const misPrestamos = new Set(prestamos?.map((p) => p.id));
      const { data: cuotas } = await cliente.from("cuotas").select("prestamo_id").limit(1000);
      expect(cuotas?.every((c) => misPrestamos.has(c.prestamo_id))).toBe(true);
      const { data: solicitudes } = await cliente.from("solicitudes").select("cliente_id");
      expect(solicitudes?.every((s) => s.cliente_id === miClienteId)).toBe(true);
      const { data: movs } = await cliente.from("movimientos").select("billetera_id").limit(1000);
      const { data: billeterasIds } = await cliente.from("billeteras").select("id");
      const ids = new Set(billeterasIds?.map((b) => b.id));
      expect(movs?.every((m) => ids.has(m.billetera_id))).toBe(true);
    });

    it("no ve los datos de otro cliente aunque los pida por su id", async () => {
      expect(otroClienteId).not.toBe("");
      for (const [tabla, columna] of [["clientes", "id"], ["billeteras", "cliente_id"], ["prestamos", "cliente_id"], ["solicitudes", "cliente_id"]]) {
        const { data } = await cliente.from(tabla).select(columna).eq(columna, otroClienteId);
        expect(data ?? [], tabla).toHaveLength(0);
      }
    });

    it("no ve tablas del personal, la bitácora ni el destino oculto del generador", async () => {
      for (const t of [...TABLAS_PERSONAL, "bitacora"]) expect(await contar(cliente, t), t).toBeLessThanOrEqual(0);
      const { error: todo } = await cliente.from("prestamos").select("*").limit(1);
      expect(todo, "select * en préstamos incluye la columna prohibida").toBeTruthy();
      const { error } = await cliente.from("prestamos").select("destino_latente").limit(1);
      expect(error, "destino_latente debe estar prohibido").toBeTruthy();
      expect(await contar(cliente, "perfiles")).toBe(1);
    });

    it("no puede escribir directo en la base (ni lo suyo ni lo ajeno)", async () => {
      expect(await escrituraRechazada(cliente.from("billeteras").update({ saldo: 999999 }).eq("cliente_id", miClienteId).select())).toBe(true);
      expect(await escrituraRechazada(cliente.from("clientes").update({ region: "Lima" }).eq("id", otroClienteId).select())).toBe(true);
      expect(await escrituraRechazada(cliente.from("movimientos").insert({ id: "rls-prueba", billetera_id: "x", fecha: "2026-01-01", tipo: "recarga", monto: 1, medio: "x", saldo_resultante: 1 }).select())).toBe(true);
      expect(await escrituraRechazada(cliente.from("perfiles").update({ rol: "admin" }).eq("email", "cliente@demo.local").select())).toBe(true);
      expect(await escrituraRechazada(cliente.from("cuotas").delete().eq("prestamo_id", "no-existe").select())).toBe(true);
    });

    it("no puede usar las funciones internas de bloqueo", async () => {
      const { error } = await cliente.rpc("rs_tomar_bloqueo", { p_dueno: "rls", p_segundos: 1 });
      expect(error).toBeTruthy();
    });
  });

  describe("analista", () => {
    it("lee toda la cartera y los KPI, pero no la bitácora ni el destino oculto", async () => {
      expect(totalClientes).toBeGreaterThan(1);
      for (const t of TABLAS_CARTERA) expect(await contar(analista, t), t).toBeGreaterThan(0);
      expect(await contar(analista, "kpi_diario")).toBeGreaterThan(0);
      expect(await contar(analista, "bitacora")).toBeLessThanOrEqual(0);
      const { error } = await analista.from("prestamos").select("destino_latente").limit(1);
      expect(error).toBeTruthy();
    });

    it("no puede escribir directo (decide solo por las rutas del servidor)", async () => {
      expect(await escrituraRechazada(analista.from("solicitudes").update({ estado: "aprobada" }).eq("cliente_id", otroClienteId).select())).toBe(true);
      expect(await escrituraRechazada(analista.from("corridas_generador").insert({ id: "rls-prueba" }).select())).toBe(true);
      expect(await escrituraRechazada(analista.from("modelos").update({ activo: true }).eq("id", "no-existe").select())).toBe(true);
    });
  });

  describe("admin", () => {
    it("lee la bitácora, pero tampoco escribe directo con la clave pública", async () => {
      expect(await contar(admin, "bitacora")).toBeGreaterThan(0);
      expect(await escrituraRechazada(admin.from("bitacora").insert({ id: "rls-prueba", usuario_id: "x", accion: "x", fecha: "2026-01-01" }).select())).toBe(true);
      expect(await escrituraRechazada(admin.from("clientes").delete().eq("id", "no-existe").select())).toBe(true);
    });
  });

  describe("anónimo (sin iniciar sesión)", () => {
    it("no lee nada, ni siquiera los productos", async () => {
      for (const t of [...TABLAS_CARTERA, ...TABLAS_PERSONAL, "productos", "perfiles", "bitacora", "control_concurrencia"]) {
        expect(await contar(anonimo, t), t).toBeLessThanOrEqual(0);
      }
    });
  });
});
