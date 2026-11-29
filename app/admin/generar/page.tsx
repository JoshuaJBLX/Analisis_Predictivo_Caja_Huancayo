import { redirect } from "next/navigation";
import { DatabaseZap } from "lucide-react";
import { FormularioGeneracion } from "@/components/admin/formulario-generacion";
import { Aviso, EtiquetaOrigen, Seccion, Tarjeta } from "@/components/ui";
import { numero, porcentaje } from "@/components/formato";
import { obtenerSesion } from "@/lib/auth";
import { obtenerParametros } from "@/lib/config";

export const dynamic = "force-dynamic";

export default async function GenerarPage() {
  const sesion = await obtenerSesion();
  if (!sesion || sesion.rol !== "admin") redirect("/login");
  const parametros = obtenerParametros();
  const maxClientes = Number(parametros.simulacion.max_clientes_por_corrida ?? 300);
  const semilla = Number(parametros.simulacion.semilla ?? 40129);
  const pi = Number(parametros.calibration.pi_objetivo ?? 0.044);

  return (
    <Seccion
      titulo="Generar cartera simulada"
      descripcion="Crea clientes, billeteras, solicitudes, préstamos y cronogramas con semilla reproducible."
      acciones={<EtiquetaOrigen origen="simulado" />}
    >
      <div className="space-y-5">
        <Aviso tipo="info">
          Los insumos reales son las tasas del tarifario V18 y las cifras públicas citadas en{" "}
          <a href="/fuentes" className="underline">Real vs simulado</a>. Los clientes y movimientos se generan con la
          semilla declarada; la calibración usa pi {porcentaje(pi, 1)} como <EtiquetaOrigen origen="supuesto" />. Las
          métricas oficiales UCI no se recalculan.
        </Aviso>

        <Tarjeta titulo="Parámetros de la corrida" descripcion={`Máximo ${numero(maxClientes)} clientes por corrida.`} icono={<DatabaseZap size={18} />}>
          <FormularioGeneracion semillaInicial={semilla} piInicial={pi} maxClientes={maxClientes} />
        </Tarjeta>
      </div>
    </Seccion>
  );
}
