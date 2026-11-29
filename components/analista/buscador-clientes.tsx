"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
  Bot,
  CreditCard,
  Search,
  ShieldCheck,
  TrendingUp,
  UserRound,
  Wallet,
} from "lucide-react";
import { Aviso, EtiquetaOrigen, Mensaje, PildoraEstado, Vacio } from "@/components/ui";
import { dinero, fechaCorta, fechaHora, numero, porcentaje } from "@/components/formato";

export interface FichaCliente {
  id: string;
  codigo: string;
  nombre: string;
  dniMask: string;
  edad: number;
  region: string;
  ingresoMensual: number;
  egresoMensual: number;
  segmento: string;
  perfilUci: { clave: string; etiqueta: string; valor: string }[];
  billetera?: {
    saldo: number;
    actualizadoAl: string;
    movimientos: { id: string; fecha: string; tipo: string; monto: number; descripcion?: string }[];
  };
  prestamos: {
    id: string;
    producto: string;
    monto: number;
    estado: string;
    banda: string;
    fechaDesembolso: string;
    nCuotas: number;
    cuotasPagadas: number;
    cuotasVencidas: number;
  }[];
  solicitudes: { id: string; fecha: string; estado: string; banda: string; probCalibrada: number }[];
  opiniones: {
    id: string;
    entidadTipo: string;
    proveedor: string;
    modelo: string;
    veredicto: string;
    prob: number | null;
    confianza: string;
    factores: string[];
    explicacion: string;
    coincideConML: boolean | null;
    fecha: string;
    error?: string;
  }[];
}

export function BuscadorClientes({ fichas }: { fichas: FichaCliente[] }) {
  const [busqueda, setBusqueda] = useState("");
  const [seleccionado, setSeleccionado] = useState<string | null>(fichas[0]?.id ?? null);
  const [error, setError] = useState<string | null>(null);

  const resultados = useMemo(() => fichas.filter((f) =>
    `${f.codigo} ${f.nombre} ${f.dniMask} ${f.region}`.toLowerCase().includes(busqueda.toLowerCase()),
  ), [fichas, busqueda]);

  const ficha = fichas.find((f) => f.id === seleccionado) ?? resultados[0];

  if (fichas.length === 0) {
    return <Vacio mensaje="Todavía no hay clientes en la cartera simulada. Genera una corrida desde el panel de administración." />;
  }

  return (
    <div className="space-y-4">
      <div className="relative max-w-xl">
        <Search size={16} className="absolute left-3 top-3 text-texto-suave" aria-hidden />
        <input
          className="w-full rounded-lg border border-borde bg-fondo py-2 pl-9 pr-3 text-base text-texto outline-none focus:border-celeste focus:ring-2 focus:ring-celeste/30"
          placeholder="Buscar por nombre, código, DNI enmascarado o región…"
          value={busqueda}
          onChange={(e) => { setBusqueda(e.target.value); setError(null); }}
          aria-label="Buscar clientes"
        />
      </div>
      <Mensaje texto={error} />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,19rem)_minmax(0,1fr)]">
        <div className="max-h-[34rem] overflow-auto rounded-xl border border-borde">
          {resultados.length === 0 ? (
            <p className="p-6 text-center text-sm text-texto-suave">Ningún cliente coincide con la búsqueda.</p>
          ) : (
            <ul>
              {resultados.map((f) => (
                <li key={f.id}>
                  <button
                    type="button"
                    onClick={() => setSeleccionado(f.id)}
                    className={`w-full border-b border-borde/60 px-3 py-3 text-left transition last:border-0 ${ficha?.id === f.id ? "bg-celeste/15" : "hover:bg-borde/40"}`}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-medium text-texto">{f.nombre}</span>
                      <PildoraEstado estado={f.solicitudes[0]?.banda ?? "Bajo"} />
                    </span>
                    <span className="mt-1 block text-xs text-texto-suave">
                      {f.codigo} · {f.dniMask} · {f.region}
                    </span>
                    <span className="mt-1 block text-xs text-texto-suave">
                      {f.prestamos.length} préstamos · {f.opiniones.length} opiniones IA
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {ficha && (
          <div className="space-y-4">
            <section className="rounded-2xl border border-borde bg-superficie p-5">
              <header className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="flex items-center gap-2 text-xl font-semibold text-texto">
                    <UserRound size={19} className="text-celeste" aria-hidden /> {ficha.nombre}
                  </h3>
                  <p className="mt-1 text-sm text-texto-suave">
                    {ficha.codigo} · {ficha.dniMask} · {ficha.edad} años · {ficha.region}
                  </p>
                </div>
                <EtiquetaOrigen origen="simulado" />
              </header>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <Dato etiqueta="Ingreso mensual" valor={dinero(ficha.ingresoMensual, 0)} icono={<TrendingUp size={15} />} />
                <Dato etiqueta="Egreso mensual" valor={dinero(ficha.egresoMensual, 0)} icono={<CreditCard size={15} />} />
                <Dato etiqueta="Segmento" valor={ficha.segmento} icono={<ShieldCheck size={15} />} small />
              </div>
            </section>

            <section className="rounded-2xl border border-borde bg-superficie p-5">
              <h3 className="flex items-center gap-2 text-lg font-semibold text-texto">
                <ShieldCheck size={18} className="text-celeste" aria-hidden /> Perfil UCI
              </h3>
              <div className="mt-2"><EtiquetaOrigen origen="oficial" texto="15 atributos categóricos del dataset UCI" /></div>
              <dl className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {ficha.perfilUci.map((atributo) => (
                  <div key={atributo.clave} className="rounded-lg bg-fondo/50 px-3 py-2">
                    <dt className="text-xs text-texto-suave">{atributo.etiqueta}</dt>
                    <dd className="mt-0.5 text-sm font-medium text-texto">{atributo.valor}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-xs text-texto-suave">
                Las etiquetas corresponden al dataset alemán South German Credit; se muestran con fines académicos.
              </p>
            </section>

            <div className="grid gap-4 xl:grid-cols-2">
              <section className="rounded-2xl border border-borde bg-superficie p-5">
                <h3 className="flex items-center gap-2 text-lg font-semibold text-texto">
                  <Wallet size={18} className="text-verde" aria-hidden /> Billetera simulada
                </h3>
                {ficha.billetera ? (
                  <>
                    <p className="mt-3 text-2xl font-semibold text-verde">{dinero(ficha.billetera.saldo)}</p>
                    <p className="text-xs text-texto-suave">Actualizado: {fechaHora(ficha.billetera.actualizadoAl)}</p>
                    <p className="mt-4 text-sm font-medium text-texto">Últimos movimientos</p>
                    {ficha.billetera.movimientos.length === 0 ? (
                      <p className="mt-2 text-xs text-texto-suave">Sin movimientos registrados.</p>
                    ) : (
                      <ul className="mt-2 space-y-1">
                        {ficha.billetera.movimientos.map((m) => (
                          <li key={m.id} className="flex flex-wrap justify-between gap-2 rounded-lg bg-fondo/50 px-3 py-2 text-xs">
                            <span className="text-texto-suave">{fechaCorta(m.fecha)} · {m.tipo.replaceAll("_", " ")}</span>
                            <span className={m.monto >= 0 ? "font-semibold text-verde" : "font-semibold text-coral"}>
                              {m.monto >= 0 ? "+" : "−"} {dinero(Math.abs(m.monto))}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                ) : (
                  <p className="mt-3 text-sm text-texto-suave">Esta ficha no tiene billetera asociada.</p>
                )}
              </section>

              <section className="rounded-2xl border border-borde bg-superficie p-5">
                <h3 className="flex items-center gap-2 text-lg font-semibold text-texto">
                  <CreditCard size={18} className="text-dorado" aria-hidden /> Préstamos
                </h3>
                {ficha.prestamos.length === 0 ? (
                  <p className="mt-3 text-sm text-texto-suave">Sin préstamos en la cartera simulada.</p>
                ) : (
                  <div className="mt-3 space-y-2">
                    {ficha.prestamos.map((p) => (
                      <article key={p.id} className="rounded-xl border border-borde bg-fondo/50 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium text-texto">{p.producto}</span>
                          <PildoraEstado estado={p.estado} />
                        </div>
                        <p className="mt-1 text-xs text-texto-suave">
                          {p.id.slice(0, 8)} · {fechaCorta(p.fechaDesembolso)} · {numero(p.nCuotas)} cuotas
                        </p>
                        <p className="mt-1 text-sm font-semibold">{dinero(p.monto)} · banda {p.banda}</p>
                        <p className="mt-1 text-xs text-texto-suave">
                          Pagadas {numero(p.cuotasPagadas)} · vencidas {numero(p.cuotasVencidas)}
                        </p>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </div>

            <section className="rounded-2xl border border-borde bg-superficie p-5">
              <h3 className="flex items-center gap-2 text-lg font-semibold text-texto">
                <Bot size={18} className="text-dorado" aria-hidden /> Opiniones de IA guardadas
              </h3>
              <div className="mt-2"><EtiquetaOrigen origen="simulado" texto="generadas con proveedor opcional" /></div>
              {ficha.opiniones.length === 0 ? (
                <div className="mt-4">
                  <Aviso>
                    No hay opiniones generativas guardadas para este cliente. La IA es opcional; la banda del modelo
                    estadístico sí está disponible.
                  </Aviso>
                </div>
              ) : (
                <div className="mt-4 space-y-2">
                  {ficha.opiniones.map((o) => (
                    <article key={o.id} className="rounded-xl border border-celeste/30 bg-fondo/50 p-3">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-texto-suave">
                        <span>{o.proveedor} · {o.modelo}</span>
                        <span>{fechaHora(o.fecha)}</span>
                        <span>Veredicto: <strong className="text-texto">{o.veredicto.replaceAll("_", " ")}</strong></span>
                        {o.prob !== null && <span>Prob. {porcentaje(o.prob)}</span>}
                        <span>Confianza {o.confianza}</span>
                        <span>¿Coincide con ML? {o.coincideConML === null ? "—" : o.coincideConML ? "sí" : "no"}</span>
                      </div>
                      {o.error ? (
                        <p className="mt-2 text-xs text-coral">Degradación: {o.error}</p>
                      ) : (
                        <>
                          <p className="mt-2 text-sm text-texto">{o.explicacion}</p>
                          {o.factores.length > 0 && (
                            <p className="mt-1 text-xs text-texto-suave">Factores: {o.factores.join(" · ")}</p>
                          )}
                        </>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>

            {ficha.solicitudes.length > 0 && (
              <section className="rounded-2xl border border-borde bg-superficie p-5">
                <h3 className="text-lg font-semibold text-texto">Historial de solicitudes</h3>
                <div className="mt-3 overflow-x-auto">
                  <table className="tabla-datos w-full text-left text-sm">
                    <thead className="text-texto-suave">
                      <tr className="border-b border-borde">
                        <th className="py-2 pr-4">Solicitud</th>
                        <th className="py-2 pr-4">Fecha</th>
                        <th className="py-2 pr-4">Banda</th>
                        <th className="py-2 pr-4">Prob. calibrada</th>
                        <th className="py-2">Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ficha.solicitudes.map((s) => (
                        <tr key={s.id} className="border-b border-borde/60 last:border-0">
                          <td className="py-2 pr-4 text-xs">{s.id.slice(0, 8)}</td>
                          <td className="py-2 pr-4">{fechaCorta(s.fecha)}</td>
                          <td className="py-2 pr-4"><PildoraEstado estado={s.banda} /></td>
                          <td className="py-2 pr-4">{porcentaje(s.probCalibrada)}</td>
                          <td className="py-2"><PildoraEstado estado={s.estado} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Dato({ etiqueta, valor, icono, small = false }: { etiqueta: string; valor: string; icono: ReactNode; small?: boolean }) {
  return (
    <div className="rounded-xl border border-borde bg-fondo/50 p-3">
      <p className="flex items-center gap-1 text-xs text-texto-suave">{icono} {etiqueta}</p>
      <p className={`mt-1 font-semibold text-texto ${small ? "text-sm" : "text-lg"}`}>{valor}</p>
    </div>
  );
}
