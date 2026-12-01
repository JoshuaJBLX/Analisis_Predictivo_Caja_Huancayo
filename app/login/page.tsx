import { redirect } from "next/navigation";
import { LogIn } from "lucide-react";
import { FormularioAcceso } from "@/components/auth/formulario-acceso";
import { Tarjeta } from "@/components/ui";
import { obtenerSesion } from "@/lib/auth";

export const dynamic = "force-dynamic";

const DESTINO: Record<string, string> = {
  cliente: "/cliente",
  analista: "/analista",
  admin: "/admin",
};

export default async function LoginPage() {
  const sesion = await obtenerSesion();
  if (sesion) redirect(DESTINO[sesion.rol] ?? "/cliente");

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="sr-only">Ingresar a RiesgoScore Huancayo</h1>
      <Tarjeta titulo="Ingresar al prototipo" descripcion="Selecciona un rol demo o crea tu propia cuenta de cliente." icono={<LogIn size={19} />}>
        <FormularioAcceso correosDemo={["cliente@demo.local", "analista@demo.local", "admin@demo.local"]} />
      </Tarjeta>
    </div>
  );
}
