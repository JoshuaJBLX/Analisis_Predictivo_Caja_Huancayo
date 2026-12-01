import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { obtenerParametros, hoyLima } from "@/lib/config";
import { hashContrasena } from "@/lib/seguridad";
import type { Database, Rol } from "@/lib/types";

export const RUTA_BASE = path.join(process.cwd(), "data", "base.json");

type Tabla = keyof Database;
type Fila = Record<string, unknown>;

/** Tablas que existen en Supabase, en ORDEN DE DEPENDENCIAS (padres antes que hijos),
 *  para que las claves foráneas se cumplan al guardar. `usuarios_locales` solo existe
 *  en el modo local (en Supabase los usuarios viven en Auth). */
export const ORDEN_ESCRITURA: Tabla[] = [
  "productos", "corridas_generador", "clientes", "perfiles", "billeteras",
  "solicitudes", "prestamos", "cuotas", "movimientos", "recordatorios",
  "notificaciones", "opiniones_ia", "modelos", "estado_sistema", "bitacora", "kpi_diario",
];

/** Columnas que el código usa con `null` explícito (las demás opcionales se omiten). */
const COLUMNAS_NULABLES: Partial<Record<Tabla, string[]>> = {
  opiniones_ia: ["prob", "coincide_con_ml"],
};

const TAM_PAGINA = 1000; // máximo de filas que la API de Supabase devuelve por consulta
const TAM_LOTE_ESCRITURA = 500;
const SEGUNDOS_BLOQUEO = 280; // menor que la duración máxima de una función en Vercel (300 s)
const ESPERA_MAX_BLOQUEO_MS = 30_000;
const VIGENCIA_VERSION_MS = 1_500;

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const llave = process.env.SUPABASE_SERVICE_ROLE_KEY;
const llaveAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

// Nunca degradar a la clave pública: las mutaciones del servidor usan la clave secreta.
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
let versionCache: number | null = null;
let versionVerificadaEn = 0;
let lecturaEnCurso: { version: number; promesa: Promise<Database> } | null = null;
let cola: Promise<unknown> = Promise.resolve();

// ---------------------------------------------------------------------------
// Funciones puras (probadas en tests/store.test.ts)
// ---------------------------------------------------------------------------

/** Marca de tiempo tal como la devuelve Postgres (`2026-11-30T02:19:16.71+00:00`). */
const TIMESTAMP_POSTGRES = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?\+00:00$/;

/** Deja una fila leída de Postgres con la misma forma que en el modo local:
 *  sin `orden_fila` (es interna), sin `null` en columnas opcionales y con las marcas
 *  de tiempo en el formato ISO de JavaScript (`…16.710Z`) que usa el resto del código. */
export function normalizarFila(tabla: Tabla, fila: Fila): Fila {
  const nulables = COLUMNAS_NULABLES[tabla] ?? [];
  const salida: Fila = {};
  for (const [k, v] of Object.entries(fila)) {
    if (k === "orden_fila") continue;
    if (v === null && !nulables.includes(k)) continue;
    salida[k] = typeof v === "string" && TIMESTAMP_POSTGRES.test(v) ? new Date(v).toISOString() : v;
  }
  return salida;
}

export interface CambiosTabla { tabla: Tabla; filas: Fila[] }

/** Filas nuevas o modificadas por tabla, en orden de dependencias. Si una columna
 *  que antes tenía valor desapareció, se envía `null` para borrarla también en Postgres. */
export function calcularCambios(antes: Database, despues: Database): CambiosTabla[] {
  const cambios: CambiosTabla[] = [];
  for (const tabla of ORDEN_ESCRITURA) {
    const previas = new Map((antes[tabla] as Fila[]).map((f) => [f.id as string, f]));
    const filas: Fila[] = [];
    for (const fila of despues[tabla] as Fila[]) {
      const previa = previas.get(fila.id as string);
      const actual = JSON.parse(JSON.stringify(fila)) as Fila; // quita `undefined`
      if (previa && JSON.stringify(previa) === JSON.stringify(actual)) continue;
      if (previa) {
        for (const k of Object.keys(previa)) if (!(k in actual)) actual[k] = null;
      }
      filas.push(actual);
    }
    if (filas.length) cambios.push({ tabla, filas });
  }
  return cambios;
}

// ---------------------------------------------------------------------------
// Modo local (data/base.json)
// ---------------------------------------------------------------------------

let mtimeLocal = -1;

function mtimeArchivo(): number {
  try { return fs.statSync(RUTA_BASE).mtimeMs; } catch { return 0; }
}

/** Auditoría A2 (H-29): cada parte del servidor (rutas API y páginas) puede tener su propia
 *  copia de este módulo. Antes la copia en memoria nunca se volvía a leer y las páginas no
 *  veían lo que guardaban las rutas (clientes generados, registros, pagos). Ahora se relee el
 *  archivo cuando su fecha de modificación cambió. */
async function leerLocal(): Promise<Database> {
  const mtime = mtimeArchivo();
  if (cache && mtime === mtimeLocal) return cache;
  try {
    const texto = fs.readFileSync(RUTA_BASE, "utf8");
    cache = { ...baseVacia(), ...(JSON.parse(texto) as Database) };
  } catch {
    cache = baseVacia();
  }
  mtimeLocal = mtime;
  return cache;
}

function persistirLocal(despues: Database): void {
  if (process.env.VERCEL) {
    // H-02: en Vercel el disco es de solo lectura; los datos se perderían.
    throw new Error("En Vercel el modo local no puede guardar datos. Configure las variables de Supabase (docs/DESPLEGAMIENTO.md).");
  }
  fs.mkdirSync(path.dirname(RUTA_BASE), { recursive: true });
  const temporal = `${RUTA_BASE}.tmp`;
  fs.writeFileSync(temporal, JSON.stringify(despues, null, 0), "utf8");
  fs.renameSync(temporal, RUTA_BASE);
  mtimeLocal = mtimeArchivo();
}

// ---------------------------------------------------------------------------
// Modo Supabase
// ---------------------------------------------------------------------------

function sb(): SupabaseClient {
  if (!clienteSupabase) throw new Error("Cliente Supabase no configurado");
  return clienteSupabase;
}

/** H-03: lee TODAS las filas (la API devuelve como máximo 1 000 por consulta). */
async function leerTablaCompleta(tabla: Tabla): Promise<Fila[]> {
  const { count, error } = await sb().from(tabla).select("id", { count: "exact", head: true });
  if (error) throw new Error(`Error al contar ${tabla}: ${error.message}`);
  const total = count ?? 0;
  const paginas = Math.ceil(total / TAM_PAGINA);
  const resultados: Fila[][] = [];
  for (let inicio = 0; inicio < paginas; inicio += 4) {
    const grupo = await Promise.all(
      Array.from({ length: Math.min(4, paginas - inicio) }, (_, j) => {
        const desde = (inicio + j) * TAM_PAGINA;
        return sb().from(tabla).select("*").order("orden_fila", { ascending: true })
          .range(desde, desde + TAM_PAGINA - 1);
      }),
    );
    for (const r of grupo) {
      if (r.error) throw new Error(`Error al leer ${tabla}: ${r.error.message}`);
      resultados.push((r.data ?? []) as Fila[]);
    }
  }
  // Por si entraron filas mientras se leía: se ordena y se quitan duplicados por id.
  const vistas = new Set<string>();
  return resultados.flat()
    .sort((a, b) => Number(a.orden_fila) - Number(b.orden_fila))
    .filter((f) => (vistas.has(f.id as string) ? false : (vistas.add(f.id as string), true)))
    .map((f) => normalizarFila(tabla, f));
}

async function leerSupabase(): Promise<Database> {
  const base = baseVacia();
  const tablas = await Promise.all(ORDEN_ESCRITURA.map((t) => leerTablaCompleta(t)));
  ORDEN_ESCRITURA.forEach((t, i) => { (base[t] as unknown[]) = tablas[i]; });
  return base;
}

async function versionRemota(): Promise<number> {
  const { data, error } = await sb().from("control_concurrencia").select("version").eq("id", "unico").single();
  if (error) throw new Error(`Error al leer la versión de datos: ${error.message}`);
  return Number(data.version);
}

async function tomarBloqueo(dueno: string): Promise<void> {
  const limite = Date.now() + ESPERA_MAX_BLOQUEO_MS;
  let espera = 150;
  for (;;) {
    const { data, error } = await sb().rpc("rs_tomar_bloqueo", { p_dueno: dueno, p_segundos: SEGUNDOS_BLOQUEO });
    if (error) throw new Error(`Error al tomar el bloqueo: ${error.message}`);
    if (data !== null && data !== undefined) return;
    if (Date.now() > limite) throw new Error("El sistema está ocupado procesando otra operación. Intenta de nuevo en unos segundos.");
    await new Promise((r) => setTimeout(r, espera));
    espera = Math.min(espera * 2, 1_500);
  }
}

async function liberarBloqueo(dueno: string, huboCambios: boolean): Promise<number> {
  const { data, error } = await sb().rpc("rs_liberar_bloqueo", { p_dueno: dueno, p_hubo_cambios: huboCambios });
  if (error) throw new Error(`Error al liberar el bloqueo: ${error.message}`);
  return Number(data);
}

async function persistirSupabase(cambios: CambiosTabla[]): Promise<void> {
  for (const { tabla, filas } of cambios) {
    for (let i = 0; i < filas.length; i += TAM_LOTE_ESCRITURA) {
      const lote = filas.slice(i, i + TAM_LOTE_ESCRITURA);
      const { error } = await sb().from(tabla).upsert(lote, { onConflict: "id" });
      if (error) throw new Error(`Error al guardar ${tabla}: ${error.message}`);
    }
  }
}

// ---------------------------------------------------------------------------
// API pública
// ---------------------------------------------------------------------------

/** Lectura de la base. En modo Supabase se usa la clave secreta; las reglas de acceso
 *  se aplican en lib/auth.ts y en las rutas de servidor. La copia en memoria se
 *  vuelve a leer cuando otra instancia del servidor guardó cambios (H-04). */
export async function leerBase(): Promise<Database> {
  if (!modoSupabase) return leerLocal();
  if (cache && Date.now() - versionVerificadaEn < VIGENCIA_VERSION_MS) return cache;
  const version = await versionRemota();
  versionVerificadaEn = Date.now();
  if (!cache || version !== versionCache) {
    // Auditoría A9 (H-86): el diseño, la página y la puesta al día piden la base a la vez;
    // con una instancia recién encendida eso eran varias descargas completas en paralelo.
    // Ahora las lecturas simultáneas de la misma versión comparten una sola descarga.
    if (!lecturaEnCurso || lecturaEnCurso.version !== version) {
      const promesa = leerSupabase();
      const lectura = { version, promesa };
      lecturaEnCurso = lectura;
      promesa.then(
        () => { if (lecturaEnCurso === lectura) lecturaEnCurso = null; },
        () => { if (lecturaEnCurso === lectura) lecturaEnCurso = null; },
      );
    }
    cache = await lecturaEnCurso.promesa;
    versionCache = version;
  }
  return cache;
}

async function mutarSupabase<T>(fn: (db: Database) => T | Promise<T>): Promise<T> {
  const dueno = crypto.randomUUID();
  await tomarBloqueo(dueno);
  let huboCambios = false;
  let guardando = false;
  try {
    const version = await versionRemota();
    if (!cache || version !== versionCache) {
      cache = await leerSupabase();
      versionCache = version;
    }
    const base = cache;
    const copia = structuredClone(base) as Database;
    const resultado = await fn(copia);
    const cambios = calcularCambios(base, copia);
    if (cambios.length) {
      guardando = true;
      huboCambios = true;
      await persistirSupabase(cambios);
    }
    cache = copia;
    return resultado;
  } catch (error) {
    if (guardando) { cache = null; versionCache = null; } // pudo quedar a medias: releer
    throw error;
  } finally {
    const nueva = await liberarBloqueo(dueno, huboCambios);
    if (cache) versionCache = nueva;
    versionVerificadaEn = Date.now();
  }
}

/** Mutación seriada: dentro de esta instancia (cola) y entre instancias (bloqueo en
 *  Supabase). Evita que dos visitas simultáneas dupliquen pagos o corridas. */
export async function mutarBase<T>(fn: (db: Database) => T | Promise<T>): Promise<T> {
  const ejecucion = cola.then(async () => {
    if (modoSupabase) return mutarSupabase(fn);
    const base = await leerBase();
    const copia = structuredClone(base) as Database;
    const resultado = await fn(copia);
    persistirLocal(copia);
    cache = copia;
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

export const CUENTAS_DEMO: [string, Rol, string][] = [
  ["cliente@demo.local", "cliente", "Cliente Demo"],
  ["analista@demo.local", "analista", "Analista Demo"],
  ["admin@demo.local", "admin", "Administrador Demo"],
];

/** Crea (o encuentra) el usuario de Supabase Auth de una cuenta demo y devuelve su id. */
async function usuarioAuthDemo(email: string, password: string, nombre: string): Promise<string> {
  const admin = sb().auth.admin;
  const creado = await admin.createUser({ email, password, email_confirm: true, user_metadata: { nombre } });
  if (creado.data.user) return creado.data.user.id;
  for (let pagina = 1; pagina <= 20; pagina++) {
    const { data, error } = await admin.listUsers({ page: pagina, perPage: 200 });
    if (error) throw new Error(`No se pudo listar usuarios de Auth: ${error.message}`);
    const existente = data.users.find((u) => u.email?.toLowerCase() === email);
    if (existente) {
      // La contraseña demo vive en DEMO_PASSWORD: se sincroniza por si cambió.
      await admin.updateUserById(existente.id, { password, email_confirm: true });
      return existente.id;
    }
    if (data.users.length < 200) break;
  }
  throw new Error(`No se pudo crear la cuenta demo ${email}: ${creado.error?.message ?? "error desconocido"}`);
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
          metricas: { fuente: "UCI South German Credit", umbral: 0.15 },
          coeficientes: { artefacto: "ml/artifacts/logistica.json" },
          activo: true, created_at: ahora,
        });
      }
      const password = process.env.DEMO_PASSWORD;
      if (!password) {
        console.warn("[seed] DEMO_PASSWORD no definido: no se crearon usuarios demo. Defínalo en .env.local.");
        return;
      }
      if (modoSupabase) {
        for (const [email, rol, nombre] of CUENTAS_DEMO) {
          if (db.perfiles.some((p) => p.email === email)) continue;
          const userId = await usuarioAuthDemo(email, password, nombre);
          const existente = db.perfiles.find((p) => p.user_id === userId);
          if (existente) { existente.email = email; existente.rol = rol; continue; }
          db.perfiles.push({ id: id(), user_id: userId, rol, nombre, email, created_at: ahora });
        }
        return;
      }
      for (const [email, rol, nombre] of CUENTAS_DEMO) {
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
            id: id(), user_id: u.id, rol: u.rol, nombre: u.nombre, email: u.email,
            cliente_id: u.cliente_id, created_at: ahora,
          });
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
  mtimeLocal = -1;
  versionCache = null;
  versionVerificadaEn = 0;
  inicializando = null;
}
