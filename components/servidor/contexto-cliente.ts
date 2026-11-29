import { redirect } from "next/navigation";
import { obtenerSesion } from "@/lib/auth";
import { leerBase } from "@/lib/db/store";
import type { Billetera, Cliente, Database, Sesion } from "@/lib/types";

/** Solo servidor: obtiene la sesión del cliente y los datos mínimos de su portal. */
export async function contextoCliente(): Promise<{
  sesion: Sesion;
  db: Database;
  cliente?: Cliente;
  billetera?: Billetera;
}> {
  const sesion = await obtenerSesion();
  if (!sesion || sesion.rol !== "cliente") redirect("/login");
  const db = await leerBase();
  return {
    sesion,
    db,
    cliente: db.clientes.find((c) => c.id === sesion.cliente_id),
    billetera: db.billeteras.find((b) => b.cliente_id === sesion.cliente_id),
  };
}
