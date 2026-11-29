import { NextResponse } from "next/server";
import { z } from "zod";
import { autorizar, errorServidor } from "@/lib/api";
import { leerBase, mutarBase } from "@/lib/db/store";
import { artefactoLogistica } from "@/lib/ml/artifacts";

export async function POST(request: Request) {
  try {
    const acceso = await autorizar(["cliente"]);
    if ("respuesta" in acceso) return acceso.respuesta;
    const base = await leerBase();
    const cliente = base.clientes.find((c) => c.id === acceso.sesion.cliente_id);
    if (!cliente) return NextResponse.json({ error: "Cliente no encontrado" }, { status: 404 });
    const esquema = z.object(Object.fromEntries(
      artefactoLogistica().features_categoricas.map((f) => [f, z.string().min(1).max(120)]),
    ));
    const datos = esquema.parse(await request.json());
    await mutarBase((db) => {
      const destino = db.clientes.find((c) => c.id === cliente.id);
      if (destino) Object.assign(destino, datos);
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorServidor(error);
  }
}
