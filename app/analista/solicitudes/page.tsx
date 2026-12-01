import { redirect } from "next/navigation";
import { ClipboardList } from "lucide-react";
import { TablaSolicitudes } from "@/components/analista/tabla-solicitudes";
import { Aviso, EtiquetaOrigen, Seccion } from "@/components/ui";
import { numero } from "@/components/formato";
import { obtenerSesion } from "@/lib/auth";
import { leerBase } from "@/lib/db/store";
import type { ParametrosUrl } from "@/lib/paginacion";
import { bandejaSolicitudes, leerFiltrosSolicitudes } from "@/lib/vistas/solicitudes";

export const dynamic = "force-dynamic";

export default async function SolicitudesPage({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  const sesion = await obtenerSesion();
  if (!sesion || (sesion.rol !== "analista" && sesion.rol !== "admin")) redirect("/login");
  const filtros = leerFiltrosSolicitudes(await searchParams);
  const db = await leerBase();
  // Auditoría A9 (H-77): filtros y página resueltos en el servidor; solo viajan 20 solicitudes.
  const bandeja = bandejaSolicitudes(db, filtros);

  return (
    <Seccion titulo="Solicitudes" descripcion="Evaluación con bandas y probabilidades del modelo oficial aplicadas a datos simulados." acciones={<EtiquetaOrigen origen="oficial" texto="UCI · bandas oficiales" />}>
      <div className="space-y-5">
        <Aviso tipo="alerta">
          La segunda opinión de IA es opcional y puede no estar disponible. Nunca sustituye la decisión humana ni revela
          etiquetas latentes de la simulación.
        </Aviso>
        {bandeja.total === 0 ? (
          <p className="rounded-xl border border-dashed border-borde p-8 text-center text-sm text-texto-suave">
            No hay solicitudes registradas. Genera una corrida desde Admin o espera a que un cliente envíe una solicitud.
          </p>
        ) : (
          <TablaSolicitudes
            filas={bandeja.filas}
            total={bandeja.total}
            pagina={bandeja.pagina}
            paginas={bandeja.paginas}
            filtradas={bandeja.filtradas}
            porEstado={bandeja.porEstado}
            filtros={{ q: filtros.q, estado: filtros.estado }}
          />
        )}
        <p className="flex items-center gap-2 text-xs text-texto-suave"><ClipboardList size={14} aria-hidden /> {numero(bandeja.total)} solicitudes en la base simulada.</p>
      </div>
    </Seccion>
  );
}
