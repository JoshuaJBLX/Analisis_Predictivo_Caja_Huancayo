import { redirect } from "next/navigation";
import { DatabaseZap, History } from "lucide-react";
import { FormularioGeneracion } from "@/components/admin/formulario-generacion";
import { Aviso, EtiquetaOrigen, PildoraEstado, Seccion, Tarjeta, Vacio } from "@/components/ui";
import { fechaHora, numero, porcentaje } from "@/components/formato";
import { leerBase } from "@/lib/db/store";
import { historialCorridas, tamanoAproximadoMb } from "@/lib/vistas/admin";
import { obtenerSesion } from "@/lib/auth";
import { obtenerParametros } from "@/lib/config";

export const dynamic = "force-dynamic";

export default async function GenerarPage() {
  const sesion = await obtenerSesion();
  if (!sesion || sesion.rol !== "admin") redirect("/login");
  const parametros = obtenerParametros();
  const maxClientes = Number(parametros.simulacion.max_clientes_por_corrida ?? 300);
  const semilla = Number(parametros.simulacion.semilla ?? 40129);
  const pi = Number(parametros.calibration.pi_objetivo ?? 0.15);
  // Auditoría A12 (H-37): historial de corridas y tamaño actual de la base (plan maestro §6).
  const db = await leerBase();
  const corridas = historialCorridas(db);
  const tamanoMb = tamanoAproximadoMb(db);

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

        <Tarjeta
          titulo="Historial de corridas"
          descripcion={`${numero(db.corridas_generador.length)} corridas · ${numero(db.clientes.length)} clientes en total · base de ≈ ${numero(tamanoMb, 0)} de 500 MB.`}
          icono={<History size={18} />}
        >
          {corridas.length === 0 ? (
            <Vacio mensaje="Todavía no hay corridas. Elige la cantidad de clientes y confirma la generación." />
          ) : (
            <div className="overflow-x-auto">
              <table className="tabla-datos w-full text-left text-sm">
                <thead className="text-texto-suave">
                  <tr className="border-b border-borde">
                    <th className="py-2 pr-4">Fecha</th>
                    <th className="py-2 pr-4">Clientes</th>
                    <th className="py-2 pr-4">Semilla</th>
                    <th className="py-2 pr-4">pi</th>
                    <th className="py-2 pr-4">Cuotas</th>
                    <th className="py-2 pr-4">Duración</th>
                    <th className="py-2">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {corridas.map((c) => (
                    <tr key={c.id} className="border-b border-borde/60 last:border-0">
                      <td className="py-2 pr-4 text-texto-suave">{fechaHora(c.created_at)}</td>
                      <td className="py-2 pr-4 font-medium">{numero(c.n_clientes)}</td>
                      <td className="py-2 pr-4">{c.semilla}</td>
                      <td className="py-2 pr-4">{porcentaje(c.pi_objetivo, 1)}</td>
                      <td className="py-2 pr-4">{numero(c.conteos?.cuotas ?? 0)}</td>
                      <td className="py-2 pr-4">{numero(c.duracion_ms / 1000, 1)} s</td>
                      <td className="py-2"><PildoraEstado estado={c.estado} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Tarjeta>
      </div>
    </Seccion>
  );
}
