import { Bell } from "lucide-react";
import { contextoCliente } from "@/components/servidor/contexto-cliente";
import { BotonMarcarLeidas } from "@/components/cliente/boton-notificaciones";
import { EtiquetaOrigen, PildoraEstado, Seccion, Tarjeta, Vacio } from "@/components/ui";
import { fechaHora } from "@/components/formato";

export const dynamic = "force-dynamic";

export default async function NotificacionesPage() {
  const { sesion, db } = await contextoCliente();
  const notificaciones = db.notificaciones
    .filter((n) => n.usuario_id === sesion.user_id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const sinLeer = notificaciones.filter((n) => !n.leido).length;

  return (
    <Seccion
      titulo="Notificaciones"
      descripcion="Avisos generados por la simulación: recargas, pagos, decisiones y recordatorios."
      acciones={<BotonMarcarLeidas deshabilitado={sinLeer === 0} />}
    >
      <Tarjeta titulo={`${notificaciones.length} notificaciones · ${sinLeer} sin leer`} icono={<Bell size={18} />}>
        <EtiquetaOrigen origen="simulado" />
        <div className="mt-4 space-y-2">
          {notificaciones.length === 0 ? (
            <Vacio mensaje="No tienes notificaciones. Recarga tu billetera o solicita un crédito para generar avisos." />
          ) : (
            notificaciones.map((n) => (
              <div key={n.id} className={`flex flex-wrap items-start justify-between gap-3 rounded-xl border p-3 ${n.leido ? "border-borde/60 bg-fondo/40" : "border-celeste/40 bg-celeste/10"}`}>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-texto">{n.texto}</p>
                  <p className="mt-1 text-xs text-texto-suave">{fechaHora(n.created_at)} · {n.tipo.replaceAll("_", " ")}</p>
                </div>
                <PildoraEstado estado={n.leido ? "pagada" : "pendiente"} />
              </div>
            ))
          )}
        </div>
      </Tarjeta>
    </Seccion>
  );
}
