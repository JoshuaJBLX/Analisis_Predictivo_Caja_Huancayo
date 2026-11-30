"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Eye, Search, Sparkles, XCircle } from "lucide-react";
import { CLASE_BOTON_SECUNDARIO, CLASE_INPUT, Mensaje, PildoraEstado } from "@/components/ui";
import { dinero, fechaCorta, leerRespuesta, mensajeError, numero, porcentaje } from "@/components/formato";

interface Factor { etiqueta: string; contribucion: number; direccion: "sube" | "baja" }
interface Opinion {
  id: string;
  proveedor: string;
  modelo: string;
  veredicto: "paga" | "no_paga" | "na";
  prob: number | null;
  confianza: string;
  factores: string[];
  explicacion: string;
  coincide_con_ml: boolean | null;
}

interface Fila {
  id: string;
  clienteId: string;
  clienteCodigo: string;
  clienteNombre: string;
  clienteEdad: number;
  clienteRegion: string;
  productoNombre: string;
  monto: number;
  cuotaEstimada: number;
  plazoMeses: number;
  frecuencia: string;
  banda: "Bajo" | "Medio" | "Alto";
  segmento: string;
  probBruta: number;
  probCalibrada: number;
  factores: Factor[];
  estado: string;
  motivo?: string;
  createdAt: string;
}

interface ResultadoDecision { ok: boolean; estado: string }
interface ResultadoOpinion { opiniones: Opinion[]; disponible: boolean; mensaje: string }

export function TablaSolicitudes({ filas }: { filas: Fila[] }) {
  const router = useRouter();
  const [busqueda, setBusqueda] = useState("");
  const [estado, setEstado] = useState("todas");
  const [motivos, setMotivos] = useState<Record<string, string>>({});
  const [procesando, setProcesando] = useState<string | null>(null);
  const [opiniones, setOpiniones] = useState<Record<string, ResultadoOpinion>>({});
  const [error, setError] = useState<string | null>(null);

  const visibles = useMemo(() => filas.filter((f) => {
    const coincide = `${f.clienteCodigo} ${f.clienteNombre} ${f.clienteRegion}`.toLowerCase().includes(busqueda.toLowerCase());
    return coincide && (estado === "todas" || f.estado === estado);
  }), [filas, busqueda, estado]);

  async function decidir(fila: Fila, decision: "aprobada" | "observada" | "rechazada") {
    setProcesando(fila.id);
    setError(null);
    try {
      const respuesta = await fetch("/api/analista/decision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ solicitud_id: fila.id, decision, motivo: motivos[fila.id] ?? "" }),
      });
      await leerRespuesta<ResultadoDecision>(respuesta);
      router.refresh();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setProcesando(null);
    }
  }

  async function pedirOpinion(fila: Fila) {
    setProcesando(fila.id);
    setError(null);
    try {
      const respuesta = await fetch("/api/ia/opinion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entidad_id: fila.id, entidad_tipo: "solicitud" }),
      });
      const datos = await leerRespuesta<ResultadoOpinion>(respuesta);
      setOpiniones((previo) => ({ ...previo, [fila.id]: datos }));
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setProcesando(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 rounded-xl border border-borde bg-fondo/50 p-3">
        <div className="relative min-w-64 flex-1">
          <Search size={15} className="absolute left-3 top-3 text-texto-suave" aria-hidden />
          <input className={`${CLASE_INPUT} pl-9`} placeholder="Buscar por código, nombre o región…" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
        </div>
        <select className={CLASE_INPUT + " max-w-52"} value={estado} onChange={(e) => setEstado(e.target.value)} aria-label="Filtrar por estado">
          <option value="todas">Todos los estados</option>
          <option value="pendiente">Pendientes</option>
          <option value="observada">Observadas</option>
          <option value="aprobada">Aprobadas</option>
          <option value="rechazada">Rechazadas</option>
        </select>
        <p className="self-center text-sm text-texto-suave">{visibles.length} de {filas.length} solicitudes</p>
      </div>

      <Mensaje texto={error} />

      {visibles.length === 0 ? (
        <p className="rounded-xl border border-dashed border-borde p-8 text-center text-sm text-texto-suave">No hay solicitudes que coincidan con el filtro.</p>
      ) : (
        <div className="space-y-4">
          {visibles.map((fila) => {
            const suben = fila.factores.filter((f) => f.direccion === "sube").slice(0, 3);
            const bajan = fila.factores.filter((f) => f.direccion === "baja").slice(0, 3);
            const decidida = fila.estado === "aprobada" || fila.estado === "rechazada";
            const opinion = opiniones[fila.id];
            return (
              <article key={fila.id} className="rounded-2xl border border-borde bg-superficie p-5">
                <header className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-lg font-semibold text-texto">
                      {fila.clienteNombre} <span className="text-sm font-normal text-texto-suave">{fila.clienteCodigo} · {fila.clienteEdad} años · {fila.clienteRegion}</span>
                    </p>
                    <p className="mt-1 text-sm text-texto-suave">
                      {fila.productoNombre} · {dinero(fila.monto)} · {fila.plazoMeses} meses · {fila.frecuencia} · {fechaCorta(fila.createdAt)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <PildoraEstado estado={fila.banda} />
                    <PildoraEstado estado={fila.estado} />
                  </div>
                </header>

                <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Dato etiqueta="Prob. bruta" valor={porcentaje(fila.probBruta)} />
                  <Dato etiqueta="Prob. calibrada" valor={porcentaje(fila.probCalibrada)} acento />
                  <Dato etiqueta="Cuota estimada" valor={dinero(fila.cuotaEstimada)} />
                  <Dato etiqueta="Segmento (K-Means)" valor={fila.segmento} />
                </div>

                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <div className="rounded-xl border border-coral/30 bg-coral/5 p-3">
                    <p className="text-sm font-semibold text-coral">Factores que suben</p>
                    {suben.length ? suben.map((f) => <FactorFila key={f.etiqueta} factor={f} sube />) : <p className="mt-1 text-xs text-texto-suave">Sin factores relevantes.</p>}
                  </div>
                  <div className="rounded-xl border border-verde/30 bg-verde/5 p-3">
                    <p className="text-sm font-semibold text-verde">Factores que bajan</p>
                    {bajan.length ? bajan.map((f) => <FactorFila key={f.etiqueta} factor={f} />) : <p className="mt-1 text-xs text-texto-suave">Sin factores relevantes.</p>}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-end gap-2">
                  <label className="min-w-56 flex-1 text-sm">
                    <span className="mb-1 block text-texto-suave">Motivo (opcional)</span>
                    <input className={CLASE_INPUT} value={motivos[fila.id] ?? ""} onChange={(e) => setMotivos((p) => ({ ...p, [fila.id]: e.target.value }))} placeholder="Observación para la bitácora" />
                  </label>
                  <button type="button" onClick={() => decidir(fila, "aprobada")} disabled={decidida || procesando === fila.id} className={CLASE_BOTON_SECUNDARIO + " border-verde/40 text-verde"}>
                    <CheckCircle2 size={14} /> Aprobar
                  </button>
                  <button type="button" onClick={() => decidir(fila, "observada")} disabled={decidida || procesando === fila.id} className={CLASE_BOTON_SECUNDARIO + " border-dorado/40 text-dorado"}>
                    <Eye size={14} /> Observar
                  </button>
                  <button type="button" onClick={() => decidir(fila, "rechazada")} disabled={decidida || procesando === fila.id} className={CLASE_BOTON_SECUNDARIO + " border-coral/40 text-coral"}>
                    <XCircle size={14} /> Rechazar
                  </button>
                  <button type="button" onClick={() => pedirOpinion(fila)} disabled={procesando === fila.id} className={CLASE_BOTON_SECUNDARIO + " border-celeste/40 text-celeste"}>
                    <Sparkles size={14} /> Segunda opinión IA
                  </button>
                </div>

                {opinion && (
                  <div className="mt-4 rounded-xl border border-celeste/30 bg-fondo/50 p-3 text-sm">
                    <p className="font-medium text-texto">{opinion.disponible ? "Opinión generativa (opcional)" : "IA no disponible"}</p>
                    <p className="mt-1 text-texto-suave">{opinion.mensaje}</p>
                    {opinion.opiniones.map((o) => (
                      <div key={o.id} className="mt-3 rounded-lg border border-borde bg-superficie p-3">
                        <p className="flex flex-wrap gap-2 text-xs text-texto-suave">
                          <span>{o.proveedor} · {o.modelo}</span>
                          <span>Veredicto: <strong className="text-texto">{o.veredicto}</strong></span>
                          {o.prob !== null && <span>Prob. {porcentaje(o.prob)}</span>}
                          <span>Confianza {o.confianza}</span>
                          <span>¿Coincide con ML? {o.coincide_con_ml === null ? "—" : o.coincide_con_ml ? "sí" : "no"}</span>
                        </p>
                        <p className="mt-2 text-texto">{o.explicacion}</p>
                        {o.factores.length > 0 && <p className="mt-1 text-xs text-texto-suave">Factores: {o.factores.join(" · ")}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Dato({ etiqueta, valor, acento = false }: { etiqueta: string; valor: string; acento?: boolean }) {
  return (
    <div className="rounded-xl bg-fondo/50 p-3">
      <p className="text-xs uppercase tracking-wide text-texto-suave">{etiqueta}</p>
      <p className={`mt-1 text-lg font-semibold ${acento ? "text-celeste" : "text-texto"}`}>{valor}</p>
    </div>
  );
}

function FactorFila({ factor, sube = false }: { factor: Factor; sube?: boolean }) {
  return (
    <div className="mt-2 flex justify-between gap-2 text-xs">
      <span className="text-texto">{factor.etiqueta}</span>
      <span className={sube ? "font-semibold text-coral" : "font-semibold text-verde"}>
        {sube ? "+" : "−"} {numero(Math.abs(factor.contribucion), 3)}
      </span>
    </div>
  );
}
