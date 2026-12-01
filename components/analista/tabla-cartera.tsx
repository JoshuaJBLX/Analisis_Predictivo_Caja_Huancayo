"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BellRing, Search, Send } from "lucide-react";
import { Actualizando, BusquedaUrl, Paginacion, useFiltrosUrl } from "@/components/filtros-url";
import {
  CLASE_BOTON,
  CLASE_BOTON_SECUNDARIO,
  CLASE_INPUT,
  Mensaje,
  PildoraEstado,
} from "@/components/ui";
import { dinero, fechaCorta, leerRespuesta, mensajeError, numero } from "@/components/formato";

import type { CuotaCartera } from "@/lib/vistas/cartera";

export type { CuotaCartera };

const MAXIMO_RECORATORIOS = 100;

/** Auditoría A9 (H-76): recibe solo la página visible; búsqueda, filtros y página van en la URL
 *  y los resuelve el servidor. La selección para recordatorios es de la página visible. */
export function TablaCartera({
  filas,
  total,
  pagina,
  paginas,
  filtradas,
  filtros,
}: {
  filas: CuotaCartera[];
  total: number;
  pagina: number;
  paginas: number;
  filtradas: number;
  filtros: { q: string; banda: string; estado: string };
}) {
  const router = useRouter();
  const { fijar, pendiente } = useFiltrosUrl();
  const [seleccionadas, setSeleccionadas] = useState<Set<string>>(new Set());
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState<string | null>(null);

  const visibles = filas;
  const hayFiltros = Boolean(filtros.q) || filtros.banda !== "todas" || filtros.estado !== "todas";

  const seleccionVisibles = visibles.filter((f) => seleccionadas.has(f.id));
  const todasVisibles = visibles.length > 0 && seleccionVisibles.length === visibles.length;

  function alternar(idCuota: string) {
    setExito(null);
    setSeleccionadas((previo) => {
      const siguiente = new Set(previo);
      if (siguiente.has(idCuota)) siguiente.delete(idCuota);
      else siguiente.add(idCuota);
      return siguiente;
    });
  }

  function alternarTodas() {
    setExito(null);
    setSeleccionadas((previo) => {
      const siguiente = new Set(previo);
      if (todasVisibles) visibles.forEach((f) => siguiente.delete(f.id));
      else visibles.slice(0, MAXIMO_RECORATORIOS).forEach((f) => siguiente.add(f.id));
      return siguiente;
    });
  }

  async function enviarRecordatorios() {
    const ids = seleccionVisibles.slice(0, MAXIMO_RECORATORIOS).map((f) => f.id);
    if (ids.length === 0) return;
    setEnviando(true);
    setError(null);
    setExito(null);
    try {
      const respuesta = await fetch("/api/analista/recordatorio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cuota_ids: ids }),
      });
      const datos = await leerRespuesta<{ ok: boolean; enviados: number }>(respuesta);
      setExito(`Se enviaron ${numero(datos.enviados)} recordatorios simulados. Se actualizó la bitácora.`);
      setSeleccionadas(new Set());
      router.refresh();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 rounded-xl border border-borde bg-fondo/50 p-3">
        <div className="relative min-w-56 flex-1">
          <Search size={15} className="absolute left-3 top-3 text-texto-suave" aria-hidden />
          <BusquedaUrl
            className={`${CLASE_INPUT} pl-9`}
            etiqueta="Buscar cuotas por cliente o código"
            placeholder="Buscar por cliente o código…"
            valor={filtros.q}
            alCambiar={(q) => fijar({ q })}
          />
        </div>
        <select className={`${CLASE_INPUT} max-w-44`} value={filtros.banda} onChange={(e) => fijar({ banda: e.target.value })} aria-label="Filtrar por banda">
          <option value="todas">Todas las bandas</option>
          <option value="Bajo">Bajo</option>
          <option value="Medio">Medio</option>
          <option value="Alto">Alto</option>
        </select>
        <select className={`${CLASE_INPUT} max-w-44`} value={filtros.estado} onChange={(e) => fijar({ estado: e.target.value })} aria-label="Filtrar por estado de cuota">
          <option value="todas">Todos los estados</option>
          <option value="pendiente">Por vencer</option>
          <option value="vencida">Vencidas</option>
          <option value="parcial">Parciales</option>
          <option value="pagada_tarde">Pagadas tarde</option>
        </select>
        <p className="self-center text-sm text-texto-suave">{numero(filtradas)} de {numero(total)} cuotas</p>
      </div>
      <Actualizando activo={pendiente} />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-celeste/30 bg-celeste/10 px-3 py-2">
        <label className="flex cursor-pointer items-center gap-2 text-sm text-texto">
          <input type="checkbox" checked={todasVisibles} onChange={alternarTodas} className="h-5 w-5 accent-[#5AA9FF]" />
          Seleccionar las cuotas de esta página
          <span className="text-texto-suave">(máx. {MAXIMO_RECORATORIOS} por envío)</span>
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-texto">{seleccionVisibles.length} seleccionadas</span>
          <button
            type="button"
            onClick={enviarRecordatorios}
            disabled={enviando || seleccionVisibles.length === 0}
            className={CLASE_BOTON}
          >
            <Send size={15} aria-hidden /> {enviando ? "Enviando…" : "Enviar recordatorios"}
          </button>
          <button
            type="button"
            onClick={() => setSeleccionadas(new Set())}
            disabled={seleccionVisibles.length === 0 || enviando}
            className={CLASE_BOTON_SECUNDARIO}
          >
            Limpiar
          </button>
        </div>
      </div>

      <Mensaje texto={error} />
      <Mensaje texto={exito} tipo="exito" />

      <div className={`overflow-x-auto rounded-xl border border-borde transition-opacity ${pendiente ? "opacity-60" : ""}`} aria-busy={pendiente}>
        {visibles.length === 0 ? (
          <p className="p-8 text-center text-sm text-texto-suave">
            {hayFiltros
              ? "No hay cuotas que coincidan con los filtros. Cambia la búsqueda o elige «Todas» en banda y estado."
              : "No hay cuotas en seguimiento: ninguna vence en los próximos 30 días ni está vencida. Genera una cartera desde Admin o usa «Poner al día»."}
          </p>
        ) : (
          <table className="tabla-datos w-full text-left text-sm">
            <thead className="bg-superficie text-texto-suave">
              <tr className="border-b border-borde">
                <th className="px-3 py-2">&nbsp;</th>
                <th className="px-3 py-2 pr-4">Cliente</th>
                <th className="px-3 py-2 pr-4">Banda</th>
                <th className="px-3 py-2 pr-4">Préstamo</th>
                <th className="px-3 py-2 pr-4">Cuota</th>
                <th className="px-3 py-2 pr-4">Vencimiento</th>
                <th className="px-3 py-2 pr-4">Monto</th>
                <th className="px-3 py-2 pr-4">Estado</th>
                <th className="px-3 py-2 pr-4">Recordatorio</th>
                <th className="px-3 py-2">Atraso</th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((f) => (
                <tr key={f.id} className="border-b border-borde/60 last:border-0">
                  <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      checked={seleccionadas.has(f.id)}
                      onChange={() => alternar(f.id)}
                      className="h-5 w-5 accent-[#5AA9FF]"
                      aria-label={`Seleccionar cuota ${f.numeroCuota} de ${f.clienteNombre}`}
                    />
                  </td>
                  <td className="px-3 py-2 pr-4">
                    <span className="font-medium">{f.clienteNombre}</span>
                    <span className="ml-2 text-xs text-texto-suave">{f.clienteCodigo}</span>
                  </td>
                  <td className="px-3 py-2 pr-4"><PildoraEstado estado={f.banda} /></td>
                  <td className="px-3 py-2 pr-4 text-xs text-texto-suave">{f.prestamoId.slice(0, 8)}</td>
                  <td className="px-3 py-2 pr-4">#{f.numeroCuota}</td>
                  <td className={`px-3 py-2 pr-4 ${f.estado === "vencida" ? "font-semibold text-coral-claro" : ""}`}>{fechaCorta(f.vencimiento)}</td>
                  <td className="px-3 py-2 pr-4 font-semibold">{dinero(f.monto)}</td>
                  <td className="px-3 py-2 pr-4"><PildoraEstado estado={f.estado} /></td>
                  <td className="px-3 py-2 pr-4 text-xs text-texto-suave">
                    {f.recordatorioEnviadoEn ? "Enviado" : "Sin enviar"}
                  </td>
                  <td className={`px-3 py-2 ${f.diasAtraso > 0 ? "font-semibold text-coral-claro" : "text-texto-suave"}`}>
                    {f.diasAtraso > 0 ? `${numero(f.diasAtraso)} d` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Paginacion
        pagina={pagina}
        paginas={paginas}
        filtradas={filtradas}
        unidad="cuotas"
        deshabilitado={pendiente}
        alCambiar={(p) => fijar({ pagina: p })}
      />

      <p className="flex items-start gap-2 text-xs text-texto-suave">
        <BellRing size={14} className="mt-0.5 shrink-0 text-celeste" />
        El recordatorio usa solo número de cuota y fecha de vencimiento; nunca incluye etiquetas latentes ni datos de la
        ficha UCI. Se registra en la bitácora y genera una notificación simulada.
      </p>
    </div>
  );
}
