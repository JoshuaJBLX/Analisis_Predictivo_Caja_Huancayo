import { NextResponse } from "next/server";
import { z } from "zod";
import { ErrorAcceso, requerirSesion } from "@/lib/auth";
import type { Rol, Sesion } from "@/lib/types";
import { resumenValidacion } from "@/lib/validacion"; // también deja zod configurado en español (H-18)

export async function autorizar(roles?: Rol[]): Promise<{ sesion: Sesion } | { respuesta: NextResponse }> {
  try {
    return { sesion: await requerirSesion(roles) };
  } catch (error) {
    return {
      respuesta: NextResponse.json(
        { error: error instanceof Error ? error.message : "No autorizado" },
        { status: error instanceof ErrorAcceso ? error.status : 401 },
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
  // Auditoría A5: un cuerpo que no es JSON es un error del que llama (400), no del servidor (500).
  if (error instanceof SyntaxError) return NextResponse.json({ error: "El cuerpo de la solicitud no es JSON válido" }, { status: 400 });
  if (!(error instanceof z.ZodError)) return null;
  // Auditoría A9 (H-18): «error» ya dice qué campo corregir y en español; «detalles» queda para depurar.
  const detalles = error.issues.slice(0, 10).map((i) => ({ campo: i.path.join("."), mensaje: i.message }));
  return NextResponse.json({ error: resumenValidacion(error), detalles }, { status: 400 });
}

export async function cuerpo<T>(request: Request): Promise<T> {
  return (await request.json()) as T;
}
