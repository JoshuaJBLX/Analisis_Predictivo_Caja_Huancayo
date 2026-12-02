"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, DatabaseZap, Info } from "lucide-react";
import { estimarFilasServidor } from "@/app/admin/generar/acciones";
import { Aviso, Campo, CLASE_BOTON, CLASE_BOTON_SECUNDARIO, CLASE_INPUT, Mensaje } from "@/components/ui";
import { fechaHora, leerRespuesta, mensajeError, numero, porcentaje } from "@/components/formato";

type Estimacion = {
  filas: number;
  mbAproximados: number;
  mbBaseDespues: number;
  detalle: Record<string, number>;
  aviso: string | null;
};

interface Corrida {
  id: string;
  n_clientes: number;
  semilla: number;
  pi_objetivo: number;
  fecha: string;
  duracion_ms: number;
  conteos: Record<string, number>;
  estado: string;
}

interface RespuestaGenerar {
  ok: boolean;
  corrida: Corrida;
  estimacion: Estimacion;
}

export function FormularioGeneracion({
  semillaInicial,
  piInicial,
  maxClientes,
}: {
  semillaInicial: number;
  piInicial: number;
  maxClientes: number;
}) {
  const router = useRouter();
  const [cantidad, setCantidad] = useState("150");
  const [semilla, setSemilla] = useState(String(semillaInicial));
  const [pi, setPi] = useState(String(piInicial));
  const [estimacion, setEstimacion] = useState<Estimacion | null>(null);
  const [calculando, setCalculando] = useState(true);
  const [paso, setPaso] = useState<"formulario" | "confirmar">("formulario");
  const [generando, setGenerando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [corrida, setCorrida] = useState<Corrida | null>(null);

  const nClientes = Number(cantidad);
  const valido = Number.isInteger(nClientes) && nClientes >= 50 && nClientes <= maxClientes;

  useEffect(() => {
    let cancelado = false;
    // La estimación es una sincronización con un servicio externo (server action);
    // las actualizaciones de estado se hacen en el callback asíncrono, nunca en el cuerpo del efecto.
    void Promise.resolve().then(async () => {
      if (!valido) {
        setEstimacion(null);
        setCalculando(false);
        return;
      }
      setCalculando(true);
      try {
        const datos = await estimarFilasServidor(nClientes);
        if (!cancelado) setEstimacion(datos);
      } catch (e) {
        if (!cancelado) setError(mensajeError(e));
      } finally {
        if (!cancelado) setCalculando(false);
      }
    });
    return () => { cancelado = true; };
  }, [nClientes, valido]);

  function revisar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setError(null);
    if (!valido) {
      setError(`Ingresa entre 50 y ${maxClientes} clientes.`);
      return;
    }
    const semillaValor = Number(semilla);
    const piValor = Number(pi);
    if (!Number.isInteger(semillaValor) || semillaValor < 1) {
      setError("La semilla debe ser un entero positivo.");
      return;
    }
    if (!Number.isFinite(piValor) || piValor < 0.005 || piValor > 0.6) {
      setError("La probabilidad objetivo debe estar entre 0,005 y 0,6.");
      return;
    }
    setCorrida(null);
    setPaso("confirmar");
  }

  async function generar() {
    setGenerando(true);
    setError(null);
    try {
      const respuesta = await fetch("/api/admin/generar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          n_clientes: nClientes,
          semilla: Number(semilla),
          pi_objetivo: Number(pi),
        }),
      });
      const datos = await leerRespuesta<RespuestaGenerar>(respuesta);
      setCorrida(datos.corrida);
      setPaso("formulario");
      router.refresh();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setGenerando(false);
    }
  }

  return (
    <div className="space-y-5">
      {paso === "formulario" ? (
        <form onSubmit={revisar} className="grid gap-5 lg:grid-cols-2">
          <div className="space-y-4">
            <Campo etiqueta="Número de clientes" ayuda={`Entre 50 y ${maxClientes} por corrida.`}>
              <input className={CLASE_INPUT} type="number" min={50} max={maxClientes} required value={cantidad} onChange={(e) => { setCantidad(e.target.value); setCorrida(null); }} />
            </Campo>
            <Campo etiqueta="Semilla" ayuda="Permite reproducir exactamente la misma cartera simulada.">
              <input className={CLASE_INPUT} type="number" min={1} step={1} required value={semilla} onChange={(e) => setSemilla(e.target.value)} />
            </Campo>
            <Campo etiqueta="Probabilidad objetivo (pi)" ayuda="Supuesto de calibración; no modifica las métricas oficiales UCI.">
              <input className={CLASE_INPUT} type="number" min={0.005} max={0.6} step={0.001} required value={pi} onChange={(e) => setPi(e.target.value)} />
            </Campo>
            <Mensaje texto={error} />
            <button type="submit" disabled={!valido} className={`${CLASE_BOTON} w-full`}>
              <DatabaseZap size={15} aria-hidden /> Revisar estimación
            </button>
          </div>

          <div className="rounded-2xl border border-borde bg-fondo/50 p-4">
            <p className="flex items-center gap-2 font-semibold text-texto"><Info size={16} className="text-celeste" /> Estimación en servidor</p>
            {calculando ? (
              <p className="mt-3 text-sm text-texto-suave">Calculando filas estimadas…</p>
            ) : estimacion ? (
              <>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <Dato etiqueta="Filas totales" valor={numero(estimacion.filas)} />
                  <Dato etiqueta="Tamaño aproximado" valor={`${numero(estimacion.mbAproximados, 2)} MB`} />
                  <Dato etiqueta="Base después de generar" valor={`≈ ${numero(estimacion.mbBaseDespues, 0)} de 500 MB`} />
                </div>
                <ul className="mt-4 space-y-1 text-xs text-texto-suave">
                  {Object.entries(estimacion.detalle).map(([tabla, porCliente]) => (
                    <li key={tabla} className="flex justify-between border-b border-borde/60 pb-1 last:border-0">
                      <span>{tabla}</span>
                      <span className="font-medium text-texto">{numero(porCliente * nClientes)}</span>
                    </li>
                  ))}
                </ul>
                {estimacion.aviso && (
                  <div className="mt-4"><Aviso tipo="alerta">{estimacion.aviso}</Aviso></div>
                )}
              </>
            ) : (
              <p className="mt-3 text-sm text-texto-suave">Ingresa una cantidad válida para ver la estimación.</p>
            )}
            <p className="mt-4 text-xs text-texto-suave">
              pi actual: {porcentaje(Number(pi) || 0, 1)} · semilla {semilla || "—"}. Las cifras son aproximadas y se
              calculan con <code className="rounded bg-superficie px-1">estimarFilas</code> en el servidor.
            </p>
          </div>
        </form>
      ) : (
        <div className="max-w-2xl rounded-2xl border border-dorado/40 bg-dorado/10 p-5">
          <h2 className="text-lg font-semibold text-texto">Confirma la generación</h2>
          <p className="mt-2 text-sm text-texto-suave">
            Se creará una cartera simulada de {numero(nClientes)} clientes con semilla {semilla} y pi{" "}
            {porcentaje(Number(pi), 1)}. La operación agrega una nueva corrida; los datos anteriores se conservan y se registran en la bitácora.
          </p>
          {estimacion?.aviso && <div className="mt-3"><Aviso tipo="alerta">{estimacion.aviso}</Aviso></div>}
          <Mensaje texto={error} />
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={generar} disabled={generando} className={CLASE_BOTON}>
              <CheckCircle2 size={15} aria-hidden /> {generando ? "Generando…" : "Confirmar generación"}
            </button>
            <button type="button" onClick={() => setPaso("formulario")} disabled={generando} className={CLASE_BOTON_SECUNDARIO}>
              <ArrowLeft size={15} aria-hidden /> Volver
            </button>
          </div>
        </div>
      )}

      {corrida && (
        <div className="rounded-2xl border border-verde/40 bg-verde/10 p-5 text-sm">
          <p className="flex items-center gap-2 text-base font-semibold text-verde">
            <CheckCircle2 size={17} aria-hidden /> Corrida {corrida.estado}
          </p>
          <p className="mt-1 text-xs text-texto-suave">
            {corrida.id.slice(0, 8)} · {fechaHora(corrida.fecha)} · {numero(corrida.duracion_ms)} ms
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {Object.entries(corrida.conteos).map(([clave, total]) => (
              <div key={clave} className="rounded-lg bg-fondo/50 px-3 py-2">
                <p className="text-xs text-texto-suave">{clave}</p>
                <p className="font-semibold">{numero(total)}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-texto-suave">
            La cartera ya quedó al día de hoy; mañana se actualiza sola al entrar. También puedes usar «Poner al día» en el <a href="/admin" className="text-celeste hover:underline">panel</a>.
          </p>
        </div>
      )}
    </div>
  );
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className="rounded-xl border border-borde bg-superficie p-3">
      <p className="text-xs text-texto-suave">{etiqueta}</p>
      <p className="mt-1 text-xl font-semibold text-texto">{valor}</p>
    </div>
  );
}
