import { NextResponse } from "next/server";
import { z } from "zod";
import { requerirSesion } from "@/lib/auth";
import type { Rol, Sesion } from "@/lib/types";

export async function autorizar(roles?: Rol[]): Promise<{ sesion: Sesion } | { respuesta: NextResponse }> {
  try {
    return { sesion: await requerirSesion(roles) };
  } catch (error) {
    return {
      respuesta: NextResponse.json(
        { error: error instanceof Error ? error.message : "No autorizado" },
        { status: 401 },
      ),
    };
  }
}

export function errorServidor(error: unknown): NextResponse {
  const validacion = errorValidacion(error);
  if (validacion) return validacion;
  // El detalle queda solo en el log del servidor; nunca se filtra al cliente.
  console.error("[RiesgoScore]", error);
  return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
}

/** Convierte errores de validación en 400 con mensajes acotados y sin trazas internas. */
export function errorValidacion(error: unknown): NextResponse | null {
  if (!(error instanceof z.ZodError)) return null;
  const detalles = error.issues.slice(0, 10).map((i) => ({ campo: i.path.join("."), mensaje: i.message }));
  return NextResponse.json({ error: "Datos inválidos", detalles }, { status: 400 });
}

export async function cuerpo<T>(request: Request): Promise<T> {
  return (await request.json()) as T;
}
