import { redirect } from "next/navigation";
import { UserPlus } from "lucide-react";
import { FormularioRegistro } from "@/components/auth/formulario-registro";
import { Aviso, Tarjeta } from "@/components/ui";
import { obtenerSesion } from "@/lib/auth";
import { obtenerParametros } from "@/lib/config";

export const dynamic = "force-dynamic";

export default async function RegistroPage() {
  const sesion = await obtenerSesion();
  if (sesion) redirect("/cliente");
  const parametros = obtenerParametros();

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="sr-only">Crear cuenta de cliente en RiesgoScore Huancayo</h1>
      <Tarjeta
        titulo="Crear cuenta de cliente"
        descripcion="Tu perfil inicial usa atributos UCI genéricos; luego podrás editarlos en Mi portal."
        icono={<UserPlus size={19} />}
      >
        <FormularioRegistro regionPorDefecto={String(parametros.simulacion.region_por_defecto ?? "Junín")} />
      </Tarjeta>
      <Aviso tipo="alerta">
        El registro crea clientes y billeteras simuladas dentro del prototipo. No se realiza ninguna validación de identidad ni operación financiera real.
      </Aviso>
    </div>
  );
}
