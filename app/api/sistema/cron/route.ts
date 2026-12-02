import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { errorServidor } from "@/lib/api";
import { ejecutarPuestaAlDia } from "@/lib/generador/ponerAlDia";

/** Auditoría A10 (decisión del dueño, 2026-12-01): tarea diaria de Vercel (vercel.json → crons)
 *  que pone la cartera al día a medianoche de Lima y, de paso, mantiene activo Supabase Free
 *  (se pausa tras 7 días sin uso). Vercel la llama con `Authorization: Bearer <CRON_SECRET>`;
 *  sin ese secreto la ruta no hace nada. */
export const dynamic = "force-dynamic";
export const maxDuration = 300; // máximo del plan Hobby con Fluid compute

const PRESUPUESTO_MS = 240_000; // deja margen bajo los 300 s

export function cronAutorizado(cabecera: string | null, secreto: string | undefined): boolean {
  if (!secreto || secreto.length < 16 || !cabecera) return false;
  const recibido = Buffer.from(cabecera);
  const esperado = Buffer.from(`Bearer ${secreto}`);
  return recibido.length === esperado.length && timingSafeEqual(recibido, esperado);
}

export async function GET(request: Request) {
  if (!process.env.CRON_SECRET) {
    return NextResponse.json({ error: "La tarea diaria no está configurada (falta CRON_SECRET)." }, { status: 503 });
  }
  if (!cronAutorizado(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  try {
    return NextResponse.json(await ejecutarPuestaAlDia(PRESUPUESTO_MS), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorServidor(error);
  }
}
