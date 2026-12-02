import Link from "next/link";
import { FileText, Wallet } from "lucide-react";
import { contextoCliente } from "@/components/servidor/contexto-cliente";
import { BotonPagar } from "@/components/cliente/boton-pagar";
import { Aviso, EtiquetaOrigen, Kpi, PildoraEstado, Seccion, Tarjeta, Vacio } from "@/components/ui";
import { dinero, fechaCorta } from "@/components/formato";
import { hoyLima } from "@/lib/config";

export const dynamic = "force-dynamic";

export default async function CuotasPage() {
  const { db, cliente, billetera } = await contextoCliente();
  const hoy = hoyLima();

  if (!cliente || !billetera) {
    return (
      <Aviso tipo="alerta">
        No hay cuotas visibles para esta cuenta demo. Crea una cuenta de cliente desde{" "}
        <Link href="/registro" className="underline">Crear cuenta</Link>.
      </Aviso>
    );
  }

  const prestamos = db.prestamos.filter((p) => p.cliente_id === cliente.id);
  const ids = new Set(prestamos.map((p) => p.id));
  const cuotas = db.cuotas
    .filter((c) => ids.has(c.prestamo_id))
    .sort((a, b) => a.fecha_vencimiento.localeCompare(b.fecha_vencimiento));
  const pagadas = cuotas.filter((c) => c.estado === "pagada" || c.estado === "pagada_tarde").length;
  const vencidas = cuotas.filter((c) => c.estado === "vencida").length;

  return (
    <Seccion titulo="Mis cuotas" descripcion="Cronograma simulado con pagos desde tu billetera ficticia." acciones={<EtiquetaOrigen origen="simulado" />}>
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <Kpi etiqueta="Saldo de billetera" valor={dinero(billetera.saldo)} nota="Recarga desde el cajero simulado" icono={<Wallet size={17} />} tono="verde" />
          <Kpi etiqueta="Cuotas pagadas" valor={String(pagadas)} nota="Incluye pagos tardíos" icono={<FileText size={17} />} />
          <Kpi etiqueta="Cuotas vencidas" valor={String(vencidas)} nota={`A la fecha ${fechaCorta(hoy)}`} icono={<FileText size={17} />} tono="rojo" />
        </div>

        <Tarjeta titulo="Detalle de cuotas" descripcion="El botón Pagar se deshabilita si la cuota ya está pagada o si tu saldo es insuficiente.">
          <div className="overflow-x-auto">
            {cuotas.length === 0 ? (
              <Vacio mensaje="Todavía no tienes cuotas. Cuando un analista apruebe una solicitud, aparecerán aquí." />
            ) : (
              <table className="tabla-datos w-full text-left text-sm">
                <thead className="text-texto-suave">
                  <tr className="border-b border-borde">
                    <th className="py-2 pr-4">Préstamo</th>
                    <th className="py-2 pr-4">Cuota</th>
                    <th className="py-2 pr-4">Vencimiento</th>
                    <th className="py-2 pr-4">Capital</th>
                    <th className="py-2 pr-4">Interés</th>
                    <th className="py-2 pr-4">Monto</th>
                    <th className="py-2 pr-4">Estado</th>
                    <th className="py-2">Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {cuotas.map((c) => {
                    const pagada = c.estado === "pagada" || c.estado === "pagada_tarde";
                    const prestamo = prestamos.find((p) => p.id === c.prestamo_id);
                    return (
                      <tr key={c.id} className="border-b border-borde/60 last:border-0">
                        <td className="py-2 pr-4 text-xs text-texto-suave">{prestamo?.id.slice(0, 8) ?? "—"}</td>
                        <td className="py-2 pr-4">#{c.numero}</td>
                        <td className={`py-2 pr-4 ${c.estado === "vencida" ? "font-semibold text-coral-claro" : ""}`}>{fechaCorta(c.fecha_vencimiento)}</td>
                        <td className="py-2 pr-4">{dinero(c.capital)}</td>
                        <td className="py-2 pr-4">{dinero(c.interes)}</td>
                        <td className="py-2 pr-4 font-semibold">{dinero(c.monto)}</td>
                        <td className="py-2 pr-4"><PildoraEstado estado={c.estado} /></td>
                        <td className="py-2">
                          <BotonPagar cuotaId={c.id} monto={c.monto} saldo={billetera.saldo} pagada={pagada} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </Tarjeta>
      </div>
    </Seccion>
  );
}
