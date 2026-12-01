import Link from "next/link";
import { ArrowRight, Bell, CreditCard, FileText, Wallet } from "lucide-react";
import { contextoCliente } from "@/components/servidor/contexto-cliente";
import { Aviso, EtiquetaOrigen, Kpi, PildoraEstado, Tarjeta, Vacio } from "@/components/ui";
import { dinero, fechaCorta, numero, porcentaje } from "@/components/formato";
import { hoyLima, obtenerParametros } from "@/lib/config";

export const dynamic = "force-dynamic";

export default async function PortalClientePage() {
  const { sesion, db, cliente, billetera } = await contextoCliente();
  const hoy = hoyLima();

  if (!cliente || !billetera) {
    return (
      <Aviso tipo="alerta">
        La cuenta demo no tiene un cliente simulado asociado. Crea una cuenta desde{" "}
        <Link href="/registro" className="underline">Crear cuenta</Link> para ver billetera, cuotas y solicitudes, o pide al
        administrador que genere una corrida de cartera simulada.
      </Aviso>
    );
  }

  const prestamosIds = new Set(db.prestamos.filter((p) => p.cliente_id === cliente.id).map((p) => p.id));
  const cuotas = db.cuotas
    .filter((c) => prestamosIds.has(c.prestamo_id) && (c.estado === "pendiente" || c.estado === "vencida"))
    .sort((a, b) => a.fecha_vencimiento.localeCompare(b.fecha_vencimiento));
  const noLeidas = db.notificaciones.filter((n) => n.usuario_id === sesion.user_id && !n.leido).length;
  const solicitudes = db.solicitudes
    .filter((s) => s.cliente_id === cliente.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const ultima = solicitudes[0];

  const parametrosRecarga = obtenerParametros().simulacion;
  const accesos = [
    { href: "/cliente/billetera", titulo: "Recargar billetera", texto: `Cajero simulado · S/ ${numero(parametrosRecarga.recarga_min_soles)} a S/ ${numero(parametrosRecarga.recarga_max_soles)}`, icono: Wallet },
    { href: "/cliente/solicitar", titulo: "Solicitar crédito", texto: "Cálculo informativo y banda de riesgo", icono: CreditCard },
    { href: "/cliente/cuotas", titulo: "Revisar cuotas", texto: "Paga desde tu saldo simulado", icono: FileText },
    { href: "/cliente/notificaciones", titulo: "Notificaciones", texto: `${noLeidas} sin leer`, icono: Bell },
  ];

  return (
    <div className="space-y-5">
      <h1 className="sr-only">Inicio del portal del cliente</h1>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi etiqueta="Saldo de billetera" valor={dinero(billetera.saldo)} nota="Monedero simulado en PEN" icono={<Wallet size={17} />} tono="verde" />
        <Kpi etiqueta="Cuotas por pagar" valor={String(cuotas.filter((c) => c.estado === "pendiente").length)} nota="Pendientes de vencimiento" icono={<FileText size={17} />} />
        <Kpi etiqueta="Cuotas vencidas" valor={String(cuotas.filter((c) => c.estado === "vencida").length)} nota="Requieren pago inmediato" icono={<CreditCard size={17} />} tono="rojo" />
        <Kpi etiqueta="Notificaciones" valor={String(noLeidas)} nota="Mensajes sin leer" icono={<Bell size={17} />} tono="ambar" />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Tarjeta titulo="Próximas cuotas" descripcion="Ordenadas por fecha de vencimiento · clientes simulados." icono={<FileText size={18} />} className="lg:col-span-2">
          <EtiquetaOrigen origen="simulado" />
          <div className="mt-3">
            {cuotas.length === 0 ? (
              <Vacio mensaje="No tienes cuotas pendientes o vencidas en este momento." />
            ) : (
              <div className="overflow-x-auto">
                <table className="tabla-datos w-full text-left text-sm">
                  <thead className="text-texto-suave">
                    <tr className="border-b border-borde"><th className="py-2 pr-4">Vencimiento</th><th className="py-2 pr-4">Cuota</th><th className="py-2 pr-4">Monto</th><th className="py-2">Estado</th></tr>
                  </thead>
                  <tbody>
                    {cuotas.slice(0, 6).map((c) => (
                      <tr key={c.id} className="border-b border-borde/60 last:border-0">
                        <td className={`py-2 pr-4 ${c.fecha_vencimiento < hoy && c.estado === "vencida" ? "font-semibold text-coral-claro" : ""}`}>
                          {fechaCorta(c.fecha_vencimiento)}
                        </td>
                        <td className="py-2 pr-4">#{c.numero}</td>
                        <td className="py-2 pr-4 font-medium">{dinero(c.monto)}</td>
                        <td className="py-2"><PildoraEstado estado={c.estado} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <Link href="/cliente/cuotas" className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-celeste hover:underline">
            Ver todas <ArrowRight size={14} aria-hidden />
          </Link>
        </Tarjeta>

        <Tarjeta titulo="Última evaluación" descripcion="Resultado del modelo oficial, aplicado a datos simulados." icono={<CreditCard size={18} />}>
          <EtiquetaOrigen origen="oficial" />
          {ultima ? (
            <div className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between"><span className="text-texto-suave">Producto</span><span className="font-medium">{db.productos.find((p) => p.id === ultima.producto_id)?.nombre ?? "—"}</span></div>
              <div className="flex justify-between"><span className="text-texto-suave">Monto</span><span className="font-medium">{dinero(ultima.monto)}</span></div>
              <div className="flex justify-between"><span className="text-texto-suave">Prob. calibrada</span><span className="font-semibold">{porcentaje(ultima.prob_calibrada)}</span></div>
              <div className="flex justify-between"><span className="text-texto-suave">Banda</span><PildoraEstado estado={ultima.banda} /></div>
              <div className="flex justify-between"><span className="text-texto-suave">Estado</span><PildoraEstado estado={ultima.estado} /></div>
            </div>
          ) : (
            <div className="mt-3"><Vacio mensaje="Aún no registras solicitudes. Puedes solicitar un crédito simulado." /></div>
          )}
        </Tarjeta>
      </div>

      <Tarjeta titulo="Accesos rápidos" descripcion="Todas las operaciones usan datos ficticios.">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {accesos.map(({ href, titulo, texto, icono: Icono }) => (
            <Link key={href} href={href} className="group rounded-xl border border-borde bg-fondo/50 p-4 transition hover:border-celeste/60 hover:bg-superficie">
              <Icono size={18} className="text-celeste" aria-hidden />
              <p className="mt-3 font-semibold text-texto">{titulo}</p>
              <p className="mt-1 text-xs text-texto-suave">{texto}</p>
              <p className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-celeste group-hover:underline">
                Abrir <ArrowRight size={12} aria-hidden />
              </p>
            </Link>
          ))}
        </div>
      </Tarjeta>
    </div>
  );
}
