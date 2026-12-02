import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { hoyLima } from "@/lib/config";
import { asegurarInicializado, clienteSupabase, id, modoSupabase, mutarBase } from "@/lib/db/store";
import { esRol, firmarSesion, hashContrasena, verificarContrasena, verificarSesion } from "@/lib/seguridad";
import type { Database, Rol, Sesion } from "@/lib/types";

const COOKIE = "rs_sesion";

async function clienteAuth() {
  const jar = await cookies();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createServerClient(url, key, {
    cookies: {
      getAll() { return jar.getAll(); },
      setAll(lista) {
        for (const { name, value, options } of lista) {
          try { jar.set(name, value, options); } catch { /* solo lectura en Server Component */ }
        }
      },
    },
  });
}

export async function obtenerSesion(): Promise<Sesion | null> {
  await asegurarInicializado();
  if (modoSupabase) {
    const supabase = await clienteAuth();
    if (!supabase) return null;
    const { data } = await supabase.auth.getUser();
    if (!data.user) return null;
    // Lectura con la sesión del usuario: RLS solo le deja ver su propio perfil.
    const { data: perfil } = await supabase.from("perfiles").select("*").eq("user_id", data.user.id).maybeSingle();
    return {
      user_id: data.user.id,
      email: data.user.email ?? "",
      rol: esRol(perfil?.rol) ? perfil.rol : "cliente",
      nombre: typeof perfil?.nombre === "string" ? perfil.nombre : data.user.email ?? "Usuario",
      cliente_id: typeof perfil?.cliente_id === "string" ? perfil.cliente_id : undefined,
    };
  }
  const jar = await cookies();
  return verificarSesion(jar.get(COOKIE)?.value);
}

export async function iniciarSesion(email: string, password: string): Promise<Sesion | null> {
  await asegurarInicializado();
  if (modoSupabase) {
    const supabase = await clienteAuth();
    if (!supabase) return null;
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error || !data.user) return null;
    const { data: perfil } = await supabase.from("perfiles").select("*").eq("user_id", data.user.id).maybeSingle();
    return {
      user_id: data.user.id,
      email: data.user.email ?? "",
      rol: esRol(perfil?.rol) ? perfil.rol : "cliente",
      nombre: typeof perfil?.nombre === "string" ? perfil.nombre : data.user.email ?? "Usuario",
      cliente_id: typeof perfil?.cliente_id === "string" ? perfil.cliente_id : undefined,
    };
  }
  return mutarBase(async (db) => {
    const usuario = db.usuarios_locales.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!usuario || !verificarContrasena(password, usuario.password_hash)) return null;
    const sesion: Sesion = {
      user_id: usuario.id, email: usuario.email, rol: usuario.rol,
      nombre: usuario.nombre, cliente_id: usuario.cliente_id,
    };
    const jar = await cookies();
    jar.set(COOKIE, await firmarSesion(sesion), {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
      path: "/", maxAge: 60 * 60 * 12,
    });
    return sesion;
  });
}

export async function cerrarSesion(): Promise<void> {
  if (modoSupabase) {
    const supabase = await clienteAuth();
    await supabase?.auth.signOut();
  }
  const jar = await cookies();
  jar.delete(COOKIE);
}

/** Edad cumplida en la fecha de hoy (America/Lima). */
export function edadCumplida(fechaNacimiento: string, hoy = hoyLima()): number {
  const [a, m, d] = fechaNacimiento.split("-").map(Number);
  const [ah, mh, dh] = hoy.split("-").map(Number);
  return ah - a - (mh < m || (mh === m && dh < d) ? 1 : 0);
}

interface DatosRegistro {
  email: string; password: string; nombres: string; apellidos: string;
  fecha_nacimiento: string; region: string;
}

/** Crea perfil, cliente (con perfil UCI neutro hasta que llene el formulario 5.3) y billetera. */
function crearClienteRegistrado(db: Database, datos: DatosRegistro, userId: string, rol: Rol = "cliente"): string {
  const ahora = new Date().toISOString();
  const clienteId = id();
  const nombre = `${datos.nombres} ${datos.apellidos}`;
  db.perfiles.push({
    id: id(), user_id: userId, rol, cliente_id: clienteId, nombre,
    email: datos.email.toLowerCase(), created_at: ahora,
  });
  db.clientes.push({
    id: clienteId, codigo: `CLI-${String(db.clientes.length + 1).padStart(6, "0")}`,
    nombres: datos.nombres, apellidos: datos.apellidos, dni_mask: "****0000",
    fecha_nacimiento: datos.fecha_nacimiento, edad: edadCumplida(datos.fecha_nacimiento), region: datos.region,
    fecha_registro: hoyLima(), origen: "registrado", sector: "No declarado",
    estado_cuenta: "Sin cuenta corriente", historial_crediticio: "Sin créditos o todos pagados",
    proposito: "Otros", ahorro: "Sin ahorro / desconocido", antiguedad_empleo: "Desempleado",
    cuota_sobre_ingreso: "< 20 %", otros_deudores: "Ninguno", anios_residencia: "< 1 año",
    patrimonio: "Sin bienes / desconocido", otros_planes_pago: "Ninguno", vivienda: "Gratuita",
    n_creditos_banco: "1", tipo_empleo: "No calificado", dependientes: "0 a 2", telefono: "Sí",
    ingreso_mensual_soles: 0, egreso_mensual_soles: 0,
    segmento: "S3 · Adultos con créditos pequeños", created_at: ahora,
  });
  db.billeteras.push({
    id: id(), cliente_id: clienteId, saldo: 0, moneda: "PEN", actualizado_al: ahora, created_at: ahora,
  });
  return clienteId;
}

export async function registrarCliente(datos: DatosRegistro): Promise<{ ok: true } | { ok: false; error: string }> {
  await asegurarInicializado();
  if (datos.password.length < 8) return { ok: false, error: "La contraseña debe tener al menos 8 caracteres" };
  const edad = edadCumplida(datos.fecha_nacimiento);
  if (!Number.isFinite(edad) || edad < 18) return { ok: false, error: "Debes ser mayor de edad (18 años o más) para registrarte" };
  if (edad > 100) return { ok: false, error: "Revisa tu fecha de nacimiento" };
  const email = datos.email.trim().toLowerCase();

  if (modoSupabase) {
    // Se crea con la API de administración y el correo ya confirmado: el plan gratis
    // de Supabase solo envía unos pocos correos por hora y la demo no depende de eso.
    const { data, error } = await clienteSupabase!.auth.admin.createUser({
      email, password: datos.password, email_confirm: true,
      user_metadata: { nombre: `${datos.nombres} ${datos.apellidos}` },
    });
    if (error || !data.user) {
      const existe = /already|registered|exists/i.test(error?.message ?? "");
      return { ok: false, error: existe ? "Ya existe una cuenta con ese correo" : "No se pudo crear la cuenta. Revisa los datos e intenta de nuevo." };
    }
    const userId = data.user.id;
    try {
      await mutarBase((db) => { crearClienteRegistrado(db, { ...datos, email }, userId); });
    } catch (fallo) {
      // Sin cliente ni billetera la cuenta no sirve: se deshace para que pueda reintentar.
      await clienteSupabase!.auth.admin.deleteUser(userId);
      throw fallo;
    }
    const supabase = await clienteAuth();
    await supabase?.auth.signInWithPassword({ email, password: datos.password });
    return { ok: true };
  }

  return mutarBase(async (db) => {
    if (db.usuarios_locales.some((u) => u.email.toLowerCase() === email)) {
      return { ok: false as const, error: "Ya existe una cuenta con ese correo" };
    }
    const userId = id();
    const nombre = `${datos.nombres} ${datos.apellidos}`;
    const clienteId = crearClienteRegistrado(db, { ...datos, email }, userId);
    db.usuarios_locales.push({
      id: userId, email, password_hash: hashContrasena(datos.password),
      rol: "cliente", nombre, cliente_id: clienteId, created_at: new Date().toISOString(),
    });
    const sesion: Sesion = { user_id: userId, email, rol: "cliente", nombre, cliente_id: clienteId };
    const jar = await cookies();
    jar.set(COOKIE, await firmarSesion(sesion), {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
      path: "/", maxAge: 60 * 60 * 12,
    });
    return { ok: true as const };
  });
}

/** Error de acceso con su código HTTP: 401 sin sesión, 403 con sesión pero sin el rol (A5). */
export class ErrorAcceso extends Error {
  constructor(mensaje: string, readonly status: 401 | 403) { super(mensaje); this.name = "ErrorAcceso"; }
}

export async function requerirSesion(roles?: Rol[]): Promise<Sesion> {
  const sesion = await obtenerSesion();
  if (!sesion) throw new ErrorAcceso("Debes iniciar sesión", 401);
  if (roles && !roles.includes(sesion.rol)) throw new ErrorAcceso("No tienes permiso para esta sección", 403);
  return sesion;
}
