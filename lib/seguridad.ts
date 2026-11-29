import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import type { Rol, Sesion } from "@/lib/types";

const ROLES: Rol[] = ["cliente", "analista", "admin"];

export function esRol(valor: unknown): valor is Rol {
  return typeof valor === "string" && ROLES.includes(valor as Rol);
}

function secreto(): Uint8Array {
  const valor = process.env.AUTH_SECRET;
  if (!valor || valor.length < 32) {
    throw new Error("AUTH_SECRET debe configurarse con al menos 32 caracteres aleatorios");
  }
  return new TextEncoder().encode(valor);
}

export function hashContrasena(contrasena: string): string {
  const sal = randomBytes(16).toString("hex");
  const hash = scryptSync(contrasena, sal, 64).toString("hex");
  return `${sal}:${hash}`;
}

export function verificarContrasena(contrasena: string, guardado: string): boolean {
  const [sal, hash] = guardado.split(":");
  if (!sal || !hash) return false;
  const calculado = scryptSync(contrasena, sal, 64);
  const esperado = Buffer.from(hash, "hex");
  return calculado.length === esperado.length && timingSafeEqual(calculado, esperado);
}

export async function firmarSesion(sesion: Sesion): Promise<string> {
  return new SignJWT({ ...sesion })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(secreto());
}

export async function verificarSesion(token: string | undefined): Promise<Sesion | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secreto());
    if (typeof payload.user_id !== "string" || !payload.user_id) return null;
    if (!esRol(payload.rol)) return null;
    return {
      user_id: payload.user_id,
      email: typeof payload.email === "string" ? payload.email : "",
      rol: payload.rol as Rol,
      nombre: typeof payload.nombre === "string" ? payload.nombre : "Usuario",
      cliente_id: typeof payload.cliente_id === "string" ? payload.cliente_id : undefined,
    };
  } catch {
    return null;
  }
}
