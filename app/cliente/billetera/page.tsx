import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Wallet } from "lucide-react";
import { contextoCliente } from "@/components/servidor/contexto-cliente";
import { FormularioRecarga } from "@/components/cliente/formulario-recarga";
import { obtenerParametros } from "@/lib/config";
import { Aviso, EtiquetaOrigen, Kpi, PildoraEstado, Tarjeta, Vacio } from "@/components/ui";
import { dinero, fechaCorta } from "@/components/formato";

export const dynamic = "force-dynamic";

const TIPO_TEXTO: Record<string, string> = {
  ingreso: "Ingreso",
  egreso: "Egreso",
  recarga: "Recarga",
  pago_cuota: "Pago de cuota",
  desembolso: "Desembolso",
};

export default async function BilleteraPage() {
  const { cliente, billetera, db } = await contextoCliente();

  if (!cliente || !billetera) {
    return (
      <Aviso tipo="alerta">
        No hay una billetera asociada a esta cuenta demo. Crea una cuenta de cliente desde{" "}
        <Link href="/registro" className="underline">Crear cuenta</Link> para usar el cajero simulado.
      </Aviso>
    );
  }

  const movimientos = db.movimientos
    .filter((m) => m.billetera_id === billetera.id)
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.created_at.localeCompare(a.created_at));
  const ingresos = movimientos.filter((m) => ["ingreso", "recarga", "desembolso"].includes(m.tipo)).reduce((s, m) => s + m.monto, 0);
  const salidas = movimientos.filter((m) => ["egreso", "pago_cuota"].includes(m.tipo)).reduce((s, m) => s + m.monto, 0);

  return (
    <div className="space-y-5">
      <h1 className="sr-only">Mi billetera simulada</h1>
      <div className="grid gap-4 sm:grid-cols-3">
        <Kpi etiqueta="Saldo disponible" valor={dinero(billetera.saldo)} nota={`Actualizado ${fechaCorta(billetera.actualizado_al)}`} icono={<Wallet size={17} />} tono="verde" />
        <Kpi etiqueta="Ingresos simulados" valor={dinero(ingresos)} nota="Ingresos, recargas y desembolsos" icono={<ArrowUpRight size={17} />} />
        <Kpi etiqueta="Salidas simuladas" valor={dinero(salidas)} nota="Egresos y pagos de cuotas" icono={<ArrowDownRight size={17} />} tono="ambar" />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Tarjeta titulo="Movimientos" descripcion="Fecha, tipo, monto y saldo resultante de la billetera ficticia." icono={<Wallet size={18} />} className="lg:col-span-2">
          <EtiquetaOrigen origen="simulado" />
          <div className="mt-3 overflow-x-auto">
            {movimientos.length === 0 ? (
              <Vacio mensaje="Todavía no hay movimientos. Realiza una recarga simulada para comenzar." />
            ) : (
              <table className="tabla-datos w-full text-left text-sm">
                <thead className="text-texto-suave">
                  <tr className="border-b border-borde">
                    <th className="py-2 pr-4">Fecha</th><th className="py-2 pr-4">Tipo</th><th className="py-2 pr-4">Monto</th><th className="py-2 pr-4">Saldo resultante</th><th className="py-2">Medio</th>
                  </tr>
                </thead>
                <tbody>
                  {movimientos.slice(0, 80).map((m) => {
                    const entra = ["ingreso", "recarga", "desembolso"].includes(m.tipo);
                    return (
                      <tr key={m.id} className="border-b border-borde/60 last:border-0">
                        <td className="py-2 pr-4 text-texto-suave">{fechaCorta(m.fecha)}</td>
                        <td className="py-2 pr-4">
                          <span className={entra ? "font-medium text-verde" : "font-medium text-texto"}>
                            {TIPO_TEXTO[m.tipo] ?? m.tipo}
                          </span>
                        </td>
                        <td className={`py-2 pr-4 font-semibold ${entra ? "text-verde" : "text-coral-claro"}`}>
                          {entra ? "+" : "−"} {dinero(m.monto)}
                        </td>
                        <td className="py-2 pr-4">{dinero(m.saldo_resultante)}</td>
                        <td className="py-2 text-xs text-texto-suave">{m.medio}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
          {movimientos.length > 80 && <p className="mt-3 text-xs text-texto-suave">Se muestran los 80 movimientos más recientes de {movimientos.length}.</p>}
        </Tarjeta>

        <div className="space-y-4">
          <FormularioRecarga saldoActual={billetera.saldo} minimo={obtenerParametros().simulacion.recarga_min_soles} maximo={obtenerParametros().simulacion.recarga_max_soles} />
          <Tarjeta titulo="Estado de la billetera">
            <div className="flex items-center justify-between text-sm">
              <span className="text-texto-suave">Moneda</span><span className="font-medium">{billetera.moneda}</span>
            </div>
            <div className="mt-2 flex items-center justify-between text-sm">
              <span className="text-texto-suave">Cliente</span><span className="font-medium">{cliente.codigo}</span>
            </div>
            <div className="mt-3"><PildoraEstado estado="vigente" /> <span className="text-xs text-texto-suave">Cuenta simulada activa</span></div>
          </Tarjeta>
        </div>
      </div>
    </div>
  );
}
