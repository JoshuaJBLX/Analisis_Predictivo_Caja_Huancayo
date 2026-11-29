import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { obtenerParametros, hoyLima } from "@/lib/config";
import { hashContrasena } from "@/lib/seguridad";
import type { Database } from "@/lib/types";

export const RUTA_BASE = path.join(process.cwd(), "data", "base.json");
const TABLAS: (keyof Database)[] = [
  "usuarios_locales", "perfiles", "clientes", "billeteras", "movimientos", "productos",
  "solicitudes", "prestamos", "cuotas", "recordatorios", "notificaciones", "opiniones_ia",
  "corridas_generador", "estado_sistema", "modelos", "bitacora", "kpi_diario",
];

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const llave = process.env.SUPABASE_SERVICE_ROLE_KEY;
const llaveAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

// Nunca degradar a la clave anon: las mutaciones del servidor usan service_role.
if (url && !llave) throw new Error("SUPABASE_SERVICE_ROLE_KEY es obligatoria cuando se configura NEXT_PUBLIC_SUPABASE_URL");
if (url && !llaveAnon) throw new Error("NEXT_PUBLIC_SUPABASE_ANON_KEY es obligatoria para el modo Supabase");

export const modoSupabase = Boolean(url && llave && llaveAnon);
export const clienteSupabase: SupabaseClient | null = modoSupabase
  ? createClient(url!, llave!, { auth: { persistSession: false, autoRefreshToken: false } })
  : null;

function baseVacia(): Database {
  return {
    usuarios_locales: [], perfiles: [], clientes: [], billeteras: [], movimientos: [],
    productos: [], solicitudes: [], prestamos: [], cuotas: [], recordatorios: [],
    notificaciones: [], opiniones_ia: [], corridas_generador: [], estado_sistema: [],
    modelos: [], bitacora: [], kpi_diario: [],
  };
}

let cache: Database | null = null;
let cola: Promise<unknown> = Promise.resolve();

async function leerLocal(): Promise<Database> {
  if (cache) return cache;
  try {
    const texto = fs.readFileSync(RUTA_BASE, "utf8");
    cache = { ...baseVacia(), ...(JSON.parse(texto) as Database) };
  } catch {
    cache = baseVacia();
  }
  return cache;
}

async function leerSupabase(): Promise<Database> {
  if (!clienteSupabase) throw new Error("Cliente Supabase no configurado");
  const resultado = await Promise.all(
    TABLAS.filter((t) => t !== "usuarios_locales").map((tabla) =>
      clienteSupabase.from(tabla).select("*").order("created_at", { ascending: true }),
    ),
  );
  const base = baseVacia();
  TABLAS.filter((t) => t !== "usuarios_locales").forEach((tabla, i) => {
    const r = resultado[i];
    if (r.error) throw new Error(`Error al leer ${tabla}: ${r.error.message}`);
    (base[tabla] as unknown[]) = (r.data ?? []) as unknown[];
  });
  return base;
}

/** Lectura de la base. En modo Supabase se usa service_role; las reglas de acceso
 *  se refuerzan en lib/auth.ts y en las rutas de servidor. */
export async function leerBase(): Promise<Database> {
  if (modoSupabase) {
    if (!cache) cache = await leerSupabase();
    return cache;
  }
  return leerLocal();
}

async function persistir(antes: Database, despues: Database): Promise<void> {
  if (modoSupabase) {
    if (!clienteSupabase) throw new Error("Cliente Supabase no configurado");
    for (const tabla of TABLAS) {
      if (tabla === "usuarios_locales") continue;
      const previos = new Map(
        (antes[tabla] as { id: string }[]).map((f) => [f.id, JSON.stringify(f)]),
      );
      const cambiados = (despues[tabla] as { id: string }[]).filter(
        (f) => previos.get(f.id) !== JSON.stringify(f),
      );
      if (cambiados.length === 0) continue;
      const { error } = await clienteSupabase.from(tabla).upsert(cambiados, { onConflict: "id" });
      if (error) throw new Error(`Error al guardar ${tabla}: ${error.message}`);
    }
    cache = despues;
    return;
  }
  fs.mkdirSync(path.dirname(RUTA_BASE), { recursive: true });
  const temporal = `${RUTA_BASE}.tmp`;
  fs.writeFileSync(temporal, JSON.stringify(despues, null, 0), "utf8");
  fs.renameSync(temporal, RUTA_BASE);
  cache = despues;
}

/** Mutación seriada: evita que dos visitas simultáneas dupliquen pagos o corridas. */
export async function mutarBase<T>(fn: (db: Database) => T | Promise<T>): Promise<T> {
  const ejecucion = cola.then(async () => {
    const base = await leerBase();
    const copia = structuredClone(base) as Database;
    const resultado = await fn(copia);
    await persistir(base, copia);
    return resultado;
  });
  cola = ejecucion.then(
    () => undefined,
    () => undefined,
  );
  return ejecucion;
}

export function id(): string {
  return crypto.randomUUID();
}

let inicializando: Promise<void> | null = null;

/** Semilla idempotente: catálogo, estado del sistema, modelo oficial y usuarios demo.
 *  Las contraseñas demo se toman de DEMO_PASSWORD (nunca se escriben en el repo). */
export function asegurarInicializado(): Promise<void> {
  if (!inicializando) {
    inicializando = mutarBase(async (db) => {
      const ahora = new Date().toISOString();
      const parametros = obtenerParametros();
      for (const p of parametros.productos) {
        if (!db.productos.some((x) => x.codigo === p.codigo)) {
          db.productos.push({ ...p, activo: p.activo !== false, created_at: ahora });
        }
      }
      if (db.estado_sistema.length === 0) {
        db.estado_sistema.push({
          id: "estado-unico", ultima_fecha_procesada: parametros.fecha_inicio,
          lock: false, version_modelo_activo: "oficial_uci_v1", created_at: ahora,
        });
      }
      if (!db.modelos.some((m) => m.tipo === "oficial_uci")) {
        db.modelos.push({
          id: "modelo-oficial-uci", tipo: "oficial_uci", fecha: ahora,
          metricas: { fuente: "UCI South German Credit",Threshold: 0.15 },
          coeficientes: { artefacto: "ml/artifacts/logistica.json" },
          activo: true, created_at: ahora,
        });
      }
      if (!modoSupabase) {
        const password = process.env.DEMO_PASSWORD;
        if (!password) {
          console.warn("[seed] DEMO_PASSWORD no definido: no se crearon usuarios demo. Defínalo en .env.local.");
          return;
        }
        const demo: [string, "cliente" | "analista" | "admin", string][] = [
          ["cliente@demo.local", "cliente", "Cliente Demo"],
          ["analista@demo.local", "analista", "Analista Demo"],
          ["admin@demo.local", "admin", "Administrador Demo"],
        ];
        for (const [email, rol, nombre] of demo) {
          if (!db.usuarios_locales.some((u) => u.email === email)) {
            db.usuarios_locales.push({
              id: id(), email, password_hash: hashContrasena(password), rol, nombre,
              created_at: ahora,
            });
          }
        }
        for (const u of db.usuarios_locales) {
          if (!db.perfiles.some((p) => p.user_id === u.id)) {
            db.perfiles.push({
              id: id(), user_id: u.id, rol: u.rol, nombre: u.nombre,
              cliente_id: u.cliente_id, created_at: ahora,
            });
          }
        }
      }
    }).catch((error) => {
      inicializando = null;
      throw error;
    });
  }
  return inicializando;
}

export function estadoDelSistema(db: Database) {
  return db.estado_sistema[0] ?? {
    id: "estado-unico", ultima_fecha_procesada: hoyLima(), lock: false,
    version_modelo_activo: "oficial_uci_v1", created_at: new Date().toISOString(),
  };
}

export function invalidarCache(): void {
  cache = null;
  inicializando = null;
}
