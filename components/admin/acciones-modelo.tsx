"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Layers3, RefreshCw } from "lucide-react";
import { Campo, CLASE_BOTON, CLASE_BOTON_SECUNDARIO, CLASE_INPUT, Mensaje, PildoraEstado } from "@/components/ui";
import { fechaHora, leerRespuesta, mensajeError, numero } from "@/components/formato";

export interface ModeloVista {
  id: string;
  tipo: string;
  fecha: string;
  activo: boolean;
  metricas: Record<string, unknown>;
}

interface RespuestaReentrenar {
  ok: boolean;
  modelo: ModeloVista;
  metricas: Record<string, unknown>;
}

interface RespuestaActivar {
  ok: boolean;
  modelo: ModeloVista;
}

export function AccionesModelo({ modelos, semillaInicial }: { modelos: ModeloVista[]; semillaInicial: number }) {
  const router = useRouter();
  const [semilla, setSemilla] = useState(String(semillaInicial));
  const [procesando, setProcesando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState<string | null>(null);

  async function reentrenar() {
    setProcesando("reentrenar");
    setError(null);
    setExito(null);
    try {
      const semillaValor = Number(semilla);
      if (!Number.isInteger(semillaValor) || semillaValor < 1) throw new Error("La semilla debe ser un entero positivo.");
      const respuesta = await fetch("/api/admin/modelo/reentrenar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ semilla: semillaValor }),
      });
      const datos = await leerRespuesta<RespuestaReentrenar>(respuesta);
      setExito(`Modelo reentrenado. AUC local ${metrica(datos.metricas, "auc")}. Queda inactivo hasta que lo actives.`);
      router.refresh();
    } catch (e) {
      setError(`No se pudo reentrenar: ${mensajeError(e)}. El modelo oficial UCI sigue vigente.`);
    } finally {
      setProcesando(null);
    }
  }

  async function activar(modelo: ModeloVista) {
    setProcesando(modelo.id);
    setError(null);
    setExito(null);
    try {
      const respuesta = await fetch("/api/admin/modelo/activar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modelo_id: modelo.id }),
      });
      await leerRespuesta<RespuestaActivar>(respuesta);
      setExito(`Modelo ${modelo.id.slice(0, 8)} activado. La versión del sistema se sincronizó.`);
      router.refresh();
    } catch (e) {
      setError(`No se pudo activar: ${mensajeError(e)}. Se mantiene la versión anterior.`);
    } finally {
      setProcesando(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-borde bg-fondo/50 p-4">
        <p className="flex items-center gap-2 font-semibold text-texto"><RefreshCw size={16} className="text-celeste" /> Reentrenamiento local</p>
        {/* Texto obligatorio del plan 5.4 (auditoría H-11). */}
        <p className="mt-2 rounded-lg border border-dorado/40 bg-dorado/10 p-3 text-sm font-medium text-texto">
          Prueba de consistencia sobre datos simulados. No mide precisión real. Demuestra que el sistema puede reentrenarse cuando lleguen datos reales de la Caja.
        </p>
        <p className="mt-1 text-sm text-texto-suave">
          Entrena una regresión logística sobre el dataset UCI con la misma partición estratificada. El resultado se
          guarda como <code className="rounded bg-superficie px-1">reentrenado_simulado</code> y nunca sobrescribe los
          artefactos oficiales. <strong>Consistencia:</strong> las métricas oficiales (AUC CV 0,804 ± 0,037; AUC prueba
          0,731; matriz 107/103/18/72) permanecen intactas; activar un modelo reentrenado solo cambia la versión
          declarada del sistema, las predicciones siguen usando los artefactos oficiales del C2.
        </p>
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <div className="min-w-48 flex-1">
            <Campo etiqueta="Semilla" ayuda="Entorno entre 1 y 2147483647.">
              <input className={CLASE_INPUT} type="number" min={1} max={2147483647} value={semilla} onChange={(e) => setSemilla(e.target.value)} />
            </Campo>
          </div>
          <button type="button" onClick={reentrenar} disabled={procesando !== null} className={CLASE_BOTON}>
            <RefreshCw size={15} aria-hidden /> {procesando === "reentrenar" ? "Reentrenando…" : "Reentrenar"}
          </button>
        </div>
      </div>

      <Mensaje texto={error} />
      <Mensaje texto={exito} tipo="exito" />

      <div className="overflow-x-auto rounded-xl border border-borde">
        {modelos.length === 0 ? (
          <p className="p-8 text-center text-sm text-texto-suave">
            Aún no hay modelos registrados. Ejecuta un reentrenamiento para crear el primer registro editable.
          </p>
        ) : (
          <table className="tabla-datos w-full text-left text-sm">
            <thead className="bg-superficie text-texto-suave">
              <tr className="border-b border-borde">
                <th className="px-3 py-2 pr-4">ID</th>
                <th className="px-3 py-2 pr-4">Tipo</th>
                <th className="px-3 py-2 pr-4">Fecha</th>
                <th className="px-3 py-2 pr-4">AUC local</th>
                <th className="px-3 py-2 pr-4">Umbral</th>
                <th className="px-3 py-2 pr-4">Estado</th>
                <th className="px-3 py-2">Acción</th>
              </tr>
            </thead>
            <tbody>
              {modelos.map((m) => (
                <tr key={m.id} className="border-b border-borde/60 last:border-0">
                  <td className="px-3 py-2 pr-4 text-xs">{m.id.slice(0, 8)}</td>
                  <td className="px-3 py-2 pr-4">{m.tipo === "oficial_uci" ? "Oficial UCI" : "Reentrenado simulado"}</td>
                  <td className="px-3 py-2 pr-4 text-xs text-texto-suave">{fechaHora(m.fecha)}</td>
                  <td className="px-3 py-2 pr-4 font-semibold">{metrica(m.metricas, "auc")}</td>
                  <td className="px-3 py-2 pr-4">{metrica(m.metricas, "umbral")}</td>
                  <td className="px-3 py-2 pr-4">
                    {m.activo ? <PildoraEstado estado="vigente" /> : <PildoraEstado estado="pendiente" />}
                  </td>
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      onClick={() => activar(m)}
                      disabled={m.activo || procesando !== null}
                      className={CLASE_BOTON_SECUNDARIO + " border-celeste/40 text-celeste"}
                    >
                      <CheckCircle2 size={14} aria-hidden /> {m.activo ? "Activo" : "Activar"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <p className="flex items-start gap-2 text-xs text-texto-suave">
        <Layers3 size={14} className="mt-0.5 shrink-0 text-celeste" />
        Si un endpoint no está disponible, la consola muestra el aviso en español y conserva la versión activa anterior.
        Las métricas oficiales exhibidas en la comparación no se alteran.
      </p>
    </div>
  );
}

function metrica(metricas: Record<string, unknown>, clave: string): string {
  const valor = metricas[clave];
  return typeof valor === "number" ? numero(valor, 3) : "—";
}
