"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { BellRing, Send } from "lucide-react";
import { CLASE_BOTON, CLASE_BOTON_SECUNDARIO, CLASE_INPUT, Mensaje, PildoraEstado } from "@/components/ui";
import { dinero, fechaCorta, leerRespuesta, mensajeError } from "@/components/formato";
import type { Alerta } from "@/lib/alertas";

const POR_PAGINA = 25;

/** Alertas preventivas (plan 5.5): ordenadas por riesgo, con acción sugerida y recordatorio
 *  individual o masivo (auditoría A2, H-36). */
export function TablaAlertas({ alertas }: { alertas: Alerta[] }) {
  const router = useRouter();
  const [nivel, setNivel] = useState("todos");
  const [pagina, setPagina] = useState(0);
  const [seleccion, setSeleccion] = useState<Set<string>>(new Set());
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState<string | null>(null);

  const filtradas = useMemo(() => alertas.filter((a) => nivel === "todos" || a.nivel === nivel), [alertas, nivel]);
  const paginas = Math.max(1, Math.ceil(filtradas.length / POR_PAGINA));
  const visibles = filtradas.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA);

  async function enviar(ids: string[]) {
    if (!ids.length) return;
    setEnviando(true);
    setError(null);
    setExito(null);
    try {
      const respuesta = await fetch("/api/analista/recordatorio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cuota_ids: ids.slice(0, 100) }),
      });
      const datos = await leerRespuesta<{ enviados: number }>(respuesta);
      setExito(`Recordatorios enviados: ${datos.enviados}. El cliente los ve en sus notificaciones.`);
      setSeleccion(new Set());
      router.refresh();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setEnviando(false);
    }
  }

  function alternar(id: string) {
    setSeleccion((previo) => {
      const nuevo = new Set(previo);
      if (nuevo.has(id)) nuevo.delete(id); else nuevo.add(id);
      return nuevo;
    });
  }

  if (!alertas.length) {
    return <p className="text-sm text-texto-suave">No hay cuotas que venzan en los próximos 7 días. Genera una cartera o ejecuta «Poner al día».</p>;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <select className={`${CLASE_INPUT} max-w-48`} value={nivel} aria-label="Filtrar por nivel de riesgo"
          onChange={(e) => { setNivel(e.target.value); setPagina(0); }}>
          <option value="todos">Todos los niveles</option>
          <option value="Alto">Riesgo alto</option>
          <option value="Medio">Riesgo medio</option>
          <option value="Bajo">Riesgo bajo</option>
        </select>
        <button type="button" className={CLASE_BOTON_SECUNDARIO} disabled={enviando}
          onClick={() => setSeleccion(new Set(filtradas.filter((a) => !a.recordatorio_enviado).slice(0, 100).map((a) => a.cuota_id)))}>
          Seleccionar sin recordatorio (máx. 100)
        </button>
        <button type="button" className={CLASE_BOTON} disabled={enviando || seleccion.size === 0} onClick={() => enviar([...seleccion])}>
          <Send size={15} aria-hidden /> {enviando ? "Enviando…" : `Enviar recordatorios (${seleccion.size})`}
        </button>
        <span className="text-sm text-texto-suave">{filtradas.length} cuotas</span>
      </div>
      <Mensaje texto={error} />
      <Mensaje texto={exito} tipo="exito" />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-left text-sm">
          <thead className="text-xs uppercase tracking-wide text-texto-suave">
            <tr className="border-b border-borde">
              <th className="px-2 py-2"><span className="sr-only">Seleccionar</span></th>
              <th className="px-2 py-2">Riesgo</th><th className="px-2 py-2">Acción sugerida</th>
              <th className="px-2 py-2">Cliente</th><th className="px-2 py-2">Banda</th><th className="px-2 py-2">Vence</th>
              <th className="px-2 py-2">Monto</th><th className="px-2 py-2">Cobertura</th><th className="px-2 py-2">Atrasos previos</th>
              <th className="px-2 py-2">Recordatorio</th>
            </tr>
          </thead>
          <tbody>
            {visibles.map((a) => (
              <tr key={a.cuota_id} className="border-b border-borde/50">
                <td className="px-2 py-2">
                  <input type="checkbox" aria-label={`Seleccionar cuota ${a.numero} de ${a.cliente_codigo}`}
                    checked={seleccion.has(a.cuota_id)} onChange={() => alternar(a.cuota_id)} />
                </td>
                <td className="px-2 py-2"><PildoraEstado estado={a.nivel} /> <span className="text-xs text-texto-suave">{a.puntos} pts</span></td>
                <td className="px-2 py-2 font-medium text-texto">{a.accion}</td>
                <td className="px-2 py-2"><span className="text-texto">{a.cliente_nombre}</span><br /><span className="text-xs text-texto-suave">{a.cliente_codigo} · cuota #{a.numero}</span></td>
                <td className="px-2 py-2"><PildoraEstado estado={a.banda} /></td>
                <td className="px-2 py-2">{fechaCorta(a.fecha_vencimiento)}<br /><span className="text-xs text-texto-suave">{a.dias_para_vencer === 0 ? "hoy" : `en ${a.dias_para_vencer} d`}</span></td>
                <td className="px-2 py-2">{dinero(a.monto)}</td>
                <td className={`px-2 py-2 ${a.cobertura < 1 ? "text-coral" : "text-texto"}`}>{a.cobertura.toFixed(1)}×</td>
                <td className="px-2 py-2">{a.atrasos_previos}{a.tiene_vencida ? " · con vencida" : ""}</td>
                <td className="px-2 py-2">
                  {a.recordatorio_enviado ? (
                    <span className="text-xs text-verde">Enviado</span>
                  ) : (
                    <button type="button" className="inline-flex items-center gap-1 rounded-md border border-celeste/40 px-2 py-1 text-xs text-celeste hover:bg-celeste/15"
                      disabled={enviando} onClick={() => enviar([a.cuota_id])}>
                      <BellRing size={13} aria-hidden /> Enviar
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {paginas > 1 && (
        <div className="flex items-center gap-2 text-sm">
          <button type="button" className={CLASE_BOTON_SECUNDARIO} disabled={pagina === 0} onClick={() => setPagina((p) => p - 1)}>Anterior</button>
          <span className="text-texto-suave">Página {pagina + 1} de {paginas}</span>
          <button type="button" className={CLASE_BOTON_SECUNDARIO} disabled={pagina + 1 >= paginas} onClick={() => setPagina((p) => p + 1)}>Siguiente</button>
        </div>
      )}
    </div>
  );
}
