import { NextResponse } from "next/server";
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
  console.error("[RiesgoScore]", error);
  return NextResponse.json(
    { error: error instanceof Error ? error.message : "Error interno del servidor" },
    { status: 500 },
  );
}

export async function cuerpo<T>(request: Request): Promise<T> {
  return (await request.json()) as T;
}
