import { NextResponse } from "next/server";
import { autorizar, errorServidor } from "@/lib/api";
import { ponerAlDia } from "@/lib/generador/ponerAlDia";

export async function POST() {
  try {
    const acceso = await autorizar(["admin"]);
    if ("respuesta" in acceso) return acceso.respuesta;
    return NextResponse.json(await ponerAlDia());
  } catch (error) {
    return errorServidor(error);
  }
}
