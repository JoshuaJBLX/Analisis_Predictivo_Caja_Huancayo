import { redirect } from "next/navigation";
import { ClipboardList } from "lucide-react";
import { TablaSolicitudes } from "@/components/analista/tabla-solicitudes";
import { Aviso, EtiquetaOrigen, Seccion } from "@/components/ui";
import { obtenerSesion } from "@/lib/auth";
import { leerBase } from "@/lib/db/store";
import type { Banda, FactorExplicacion } from "@/lib/types";

export const dynamic = "force-dynamic";

const ORDEN: Record<string, number> = { pendiente: 0, observada: 1, aprobada: 2, rechazada: 3 };

export default async function SolicitudesPage() {
  const sesion = await obtenerSesion();
  if (!sesion || (sesion.rol !== "analista" && sesion.rol !== "admin")) redirect("/login");
  const db = await leerBase();

  // Proyección explícita: nunca se envía `destino_latente` a la UI.
  const filas = db.solicitudes
    .slice()
    .sort((a, b) => (ORDEN[a.estado] - ORDEN[b.estado]) || b.created_at.localeCompare(a.created_at))
    .map((s) => {
      const cliente = db.clientes.find((c) => c.id === s.cliente_id);
      const producto = db.productos.find((p) => p.id === s.producto_id);
      return {
        id: s.id,
        clienteId: s.cliente_id,
        clienteCodigo: cliente?.codigo ?? "—",
        clienteNombre: cliente ? `${cliente.nombres} ${cliente.apellidos}` : "Cliente no encontrado",
        clienteEdad: cliente?.edad ?? 0,
        clienteRegion: cliente?.region ?? "—",
        productoNombre: producto?.nombre ?? s.producto_id,
        monto: s.monto,
        cuotaEstimada: s.cuota_estimada,
        plazoMeses: s.plazo_meses,
        frecuencia: s.frecuencia,
        banda: s.banda as Banda,
        segmento: s.segmento,
        probBruta: s.prob_riesgo_bruta,
        probCalibrada: s.prob_calibrada,
        factores: (s.factores ?? []) as FactorExplicacion[],
        estado: s.estado,
        motivo: s.motivo,
        createdAt: s.created_at,
      };
    });

  return (
    <Seccion titulo="Solicitudes" descripcion="Evaluación con bandas y probabilidades del modelo oficial aplicadas a datos simulados." acciones={<EtiquetaOrigen origen="oficial" texto="UCI · bandas oficiales" />}>
      <div className="space-y-5">
        <Aviso tipo="alerta">
          La segunda opinión de IA es opcional y puede no estar disponible. Nunca sustituye la decisión humana ni revela
          etiquetas latentes de la simulación.
        </Aviso>
        {filas.length === 0 ? (
          <p className="rounded-xl border border-dashed border-borde p-8 text-center text-sm text-texto-suave">
            No hay solicitudes registradas. Genera una corrida desde Admin o espera a que un cliente envíe una solicitud.
          </p>
        ) : (
          <TablaSolicitudes filas={filas} />
        )}
        <p className="flex items-center gap-2 text-xs text-texto-suave"><ClipboardList size={14} /> {filas.length} solicitudes en la base simulada.</p>
      </div>
    </Seccion>
  );
}
