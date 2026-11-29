import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { asegurarInicializado, id, leerBase, modoSupabase, mutarBase } from "@/lib/db/store";
import { esRol, firmarSesion, hashContrasena, verificarContrasena, verificarSesion } from "@/lib/seguridad";
import type { Rol, Sesion, UsuarioLocal } from "@/lib/types";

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
    const { data: perfil } = await supabase.from("perfiles").select("*").eq("user_id", data.user.id).maybeSingle();
    return {
      user_id: data.user.id,
      email: data.user.email ?? "",
      rol: esRol(perfil?.rol) ? perfil.rol : "cliente",
      nombre: typeof (perfil as { nombre_visible?: unknown } | null)?.nombre_visible === "string"
        ? (perfil as { nombre_visible: string }).nombre_visible
        : typeof perfil?.nombre === "string" ? perfil.nombre : data.user.email ?? "Usuario",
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
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return null;
    return obtenerSesion();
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

export async function registrarCliente(datos: {
  email: string; password: string; nombres: string; apellidos: string;
  fecha_nacimiento: string; region: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  await asegurarInicializado();
  const ahora = new Date().toISOString();
  if (modoSupabase) {
    const supabase = await clienteAuth();
    if (!supabase) return { ok: false, error: "Supabase no disponible" };
    const { error } = await supabase.auth.signUp({ email: datos.email, password: datos.password });
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  }
  if (datos.password.length < 8) return { ok: false, error: "La contraseña debe tener al menos 8 caracteres" };
  return mutarBase(async (db) => {
    if (db.usuarios_locales.some((u) => u.email.toLowerCase() === datos.email.toLowerCase())) {
      return { ok: false as const, error: "Ya existe una cuenta con ese correo" };
    }
    const clienteId = id();
    const anio = Number(datos.fecha_nacimiento.slice(0, 4));
    const edad = Math.max(18, new Date().getUTCFullYear() - anio);
    const usuario: UsuarioLocal = {
      id: id(), email: datos.email, password_hash: hashContrasena(datos.password),
      rol: "cliente", nombre: `${datos.nombres} ${datos.apellidos}`, cliente_id: clienteId,
      created_at: ahora,
    };
    db.usuarios_locales.push(usuario);
    db.perfiles.push({
      id: id(), user_id: usuario.id, rol: "cliente", cliente_id: clienteId,
      nombre: usuario.nombre, created_at: ahora,
    });
    db.clientes.push({
      id: clienteId, codigo: `CLI-${String(db.clientes.length + 1).padStart(6, "0")}`,
      nombres: datos.nombres, apellidos: datos.apellidos, dni_mask: "****0000",
      fecha_nacimiento: datos.fecha_nacimiento, edad, region: datos.region,
      fecha_registro: ahora.slice(0, 10), origen: "registrado", sector: "No declarado",
      estado_cuenta: "Sin cuenta corriente", historial_crediticio: "Sin créditos o todos pagados",
      proposito: "Otros", ahorro: "Sin ahorro / desconocido", antiguedad_empleo: "Desempleado",
      cuota_sobre_ingreso: "< 20 %", otros_deudores: "Ninguno", anios_residencia: "< 1 año",
      patrimonio: "Sin bienes / desconocido", otros_planes_pago: "Ninguna", vivienda: "Gratuita",
      n_creditos_banco: "1", tipo_empleo: "No calificado", dependientes: "0 a 2", telefono: "Sí",
      ingreso_mensual_soles: 0, egreso_mensual_soles: 0,
      segmento: "S3 · Adultos con créditos pequeños", created_at: ahora,
    });
    db.billeteras.push({
      id: id(), cliente_id: clienteId, saldo: 0, moneda: "PEN", actualizado_al: ahora, created_at: ahora,
    });
    const sesion: Sesion = {
      user_id: usuario.id, email: usuario.email, rol: "cliente",
      nombre: usuario.nombre, cliente_id: clienteId,
    };
    const jar = await cookies();
    jar.set(COOKIE, await firmarSesion(sesion), {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
      path: "/", maxAge: 60 * 60 * 12,
    });
    return { ok: true as const };
  });
}

export async function requerirSesion(roles?: Rol[]): Promise<Sesion> {
  const sesion = await obtenerSesion();
  if (!sesion) throw new Error("Debes iniciar sesión");
  if (roles && !roles.includes(sesion.rol)) throw new Error("No tienes permiso para esta sección");
  return sesion;
}

export async function usuarioPorId(userId: string): Promise<UsuarioLocal | undefined> {
  await asegurarInicializado();
  if (modoSupabase) return undefined;
  const base = await leerBase();
  return base.usuarios_locales.find((u) => u.id === userId);
}
