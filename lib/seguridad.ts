import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import type { Sesion } from "@/lib/types";

const SECRETO = process.env.AUTH_SECRET ?? "riesgoscore-desarrollo-cambiar-en-produccion-40129";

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
    .sign(new TextEncoder().encode(SECRETO));
}

export async function verificarSesion(token: string | undefined): Promise<Sesion | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(SECRETO));
    if (!payload.user_id || !payload.rol) return null;
    return {
      user_id: String(payload.user_id),
      email: String(payload.email ?? ""),
      rol: payload.rol as Sesion["rol"],
      nombre: String(payload.nombre ?? "Usuario"),
      cliente_id: payload.cliente_id ? String(payload.cliente_id) : undefined,
    };
  } catch {
    return null;
  }
}
