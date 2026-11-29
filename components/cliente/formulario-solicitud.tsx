"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowDownRight, ArrowUpRight, Calculator, CreditCard, Info } from "lucide-react";
import { estimarCuotaServidor } from "@/app/cliente/solicitar/acciones";
import { Aviso, Campo, CLASE_BOTON, CLASE_INPUT, EtiquetaOrigen, Mensaje, PildoraEstado } from "@/components/ui";
import { dinero, fechaCorta, leerRespuesta, mensajeError, numero, porcentaje } from "@/components/formato";

interface ProductoVista {
  id: string;
  nombre: string;
  codigo: string;
  monto_min_soles: number;
  monto_max_soles: number;
  plazo_min_meses: number;
  plazo_max_meses: number;
  frecuencias_permitidas: string[];
  tea_min: number;
  tea_max: number;
  origen: string;
  fuente?: string;
}

interface Factor {
  etiqueta: string;
  contribucion: number;
  direccion: "sube" | "baja";
}

interface SolicitudResponse {
  id: string;
  monto: number;
  plazo_meses: number;
  frecuencia: string;
  n_cuotas: number;
  cuota_estimada: number;
  prob_riesgo_bruta: number;
  prob_calibrada: number;
  banda: "Bajo" | "Medio" | "Alto";
  segmento: string;
  factores: Factor[];
  estado: string;
  created_at: string;
}

const DIAS: Record<string, number> = { Mensual: 30, Quincenal: 15, Semanal: 7, Diaria: 1 };

function cantidadCuotas(plazo: number, frecuencia: string): number {
  return Math.max(1, Math.round((plazo * 30) / (DIAS[frecuencia] ?? 30)));
}

export function FormularioSolicitud({ productos }: { productos: ProductoVista[] }) {
  const router = useRouter();
  const [productoId, setProductoId] = useState(productos[0]?.id ?? "");
  const producto = productos.find((p) => p.id === productoId);
  const [monto, setMonto] = useState(String(productos[0]?.monto_min_soles ?? 1000));
  const [plazo, setPlazo] = useState(String(productos[0]?.plazo_min_meses ?? 12));
  const [frecuencia, setFrecuencia] = useState(productos[0]?.frecuencias_permitidas[0] ?? "Mensual");
  const [cuota, setCuota] = useState<number | null>(null);
  const [calculando, setCalculando] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultado, setResultado] = useState<SolicitudResponse | null>(null);

  useEffect(() => {
    let cancelado = false;
    // Cálculo informativo en servidor: el estado se actualiza en el callback asíncrono.
    void Promise.resolve().then(async () => {
      const valorMonto = Number(monto);
      const valorPlazo = Number(plazo);
      if (!producto || !Number.isFinite(valorMonto) || !Number.isFinite(valorPlazo) || valorMonto <= 0 || valorPlazo <= 0) {
        setCuota(null);
        return;
      }
      setCalculando(true);
      try {
        const valor = await estimarCuotaServidor(valorMonto, producto.tea_min, frecuencia, cantidadCuotas(valorPlazo, frecuencia));
        if (!cancelado) setCuota(valor);
      } catch {
        if (!cancelado) setCuota(null);
      } finally {
        if (!cancelado) setCalculando(false);
      }
    });
    return () => { cancelado = true; };
  }, [monto, plazo, frecuencia, producto]);

  function cambiarProducto(id: string) {
    const p = productos.find((x) => x.id === id);
    setProductoId(id);
    if (p) {
      setMonto(String(p.monto_min_soles));
      setPlazo(String(p.plazo_min_meses));
      setFrecuencia(p.frecuencias_permitidas[0] ?? "Mensual");
    }
    setResultado(null);
    setError(null);
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setError(null);
    setResultado(null);
    if (!producto) { setError("Selecciona un producto."); return; }
    const valorMonto = Number(monto);
    const valorPlazo = Number(plazo);
    if (valorMonto < producto.monto_min_soles || valorMonto > producto.monto_max_soles) {
      setError(`El monto debe estar entre ${dinero(producto.monto_min_soles, 0)} y ${dinero(producto.monto_max_soles, 0)}.`);
      return;
    }
    if (valorPlazo < producto.plazo_min_meses || valorPlazo > producto.plazo_max_meses) {
      setError(`El plazo debe estar entre ${producto.plazo_min_meses} y ${producto.plazo_max_meses} meses.`);
      return;
    }
    if (!producto.frecuencias_permitidas.includes(frecuencia)) {
      setError("La frecuencia elegida no está permitida para este producto.");
      return;
    }

    setCargando(true);
    try {
      const respuesta = await fetch("/api/cliente/solicitud", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          producto_id: producto.id,
          monto: valorMonto,
          plazo_meses: valorPlazo,
          frecuencia,
          n_cuotas: cantidadCuotas(valorPlazo, frecuencia),
        }),
      });
      const datos = await leerRespuesta<{ ok: boolean; solicitud: SolicitudResponse }>(respuesta);
      setResultado(datos.solicitud);
      router.refresh();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setCargando(false);
    }
  }

  const suben = resultado?.factores.filter((f) => f.direccion === "sube").slice(0, 4) ?? [];
  const bajan = resultado?.factores.filter((f) => f.direccion === "baja").slice(0, 4) ?? [];

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <form onSubmit={enviar} className="space-y-4 lg:col-span-2">
        <Campo etiqueta="Producto" ayuda="Los rangos son supuestos del prototipo; las TEA del tarifario V18 son reales.">
          <select className={CLASE_INPUT} value={productoId} onChange={(e) => cambiarProducto(e.target.value)} required>
            {productos.map((p) => <option key={p.id} value={p.id}>{p.nombre} · {p.codigo}</option>)}
          </select>
        </Campo>

        {producto && (
          <div className="flex flex-wrap gap-2 rounded-xl border border-borde bg-fondo/50 p-3 text-xs">
            <EtiquetaOrigen origen="supuesto" texto={`montos y plazos · ${dinero(producto.monto_min_soles, 0)} – ${dinero(producto.monto_max_soles, 0)} · ${producto.plazo_min_meses}–${producto.plazo_max_meses} meses`} />
            <EtiquetaOrigen origen="real" texto={`TEA ${porcentaje(producto.tea_min, 2, true)} – ${porcentaje(producto.tea_max, 2, true)} · tarifario V18`} />
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Monto (soles)">
            <input type="number" className={CLASE_INPUT} min={producto?.monto_min_soles ?? 1} max={producto?.monto_max_soles ?? 1} step="50" required value={monto} onChange={(e) => { setMonto(e.target.value); setResultado(null); }} />
          </Campo>
          <Campo etiqueta="Plazo (meses)">
            <input type="number" className={CLASE_INPUT} min={producto?.plazo_min_meses ?? 1} max={producto?.plazo_max_meses ?? 1} required value={plazo} onChange={(e) => { setPlazo(e.target.value); setResultado(null); }} />
          </Campo>
        </div>

        <Campo etiqueta="Frecuencia de pago">
          <select className={CLASE_INPUT} value={frecuencia} onChange={(e) => { setFrecuencia(e.target.value); setResultado(null); }} required>
            {(producto?.frecuencias_permitidas ?? []).map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
        </Campo>

        <div className="rounded-xl border border-celeste/30 bg-celeste/10 p-4">
          <p className="flex items-center gap-2 text-sm font-medium text-celeste"><Calculator size={16} /> Cálculo informativo de la cuota</p>
          <p className="mt-2 text-2xl font-semibold text-texto">
            {calculando ? "Calculando…" : cuota === null ? "No disponible" : dinero(cuota)}
          </p>
          <p className="mt-1 text-xs text-texto-suave">
            French · TEA mínima del producto · {cantidadCuotas(Number(plazo) || 0, frecuencia)} cuotas. No es una oferta comercial.
          </p>
        </div>

        <Mensaje texto={error} />
        <button type="submit" disabled={cargando || !producto} className={`${CLASE_BOTON} w-full`}>
          <CreditCard size={15} aria-hidden /> {cargando ? "Enviando solicitud…" : "Enviar solicitud simulada"}
        </button>
      </form>

      <div className="space-y-4">
        {resultado ? (
          <div className="tarjeta-sombra rounded-2xl border border-verde/40 bg-superficie p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-semibold text-texto">Resultado del modelo</h3>
              <PildoraEstado estado={resultado.banda} />
            </div>
            <p className="mt-1 text-xs text-texto-suave">{fechaCorta(resultado.created_at)} · banda oficial UCI</p>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between border-b border-borde/60 pb-1"><dt className="text-texto-suave">Prob. bruta</dt><dd className="font-semibold">{porcentaje(resultado.prob_riesgo_bruta)}</dd></div>
              <div className="flex justify-between border-b border-borde/60 pb-1"><dt className="text-texto-suave">Prob. calibrada</dt><dd className="font-semibold text-celeste">{porcentaje(resultado.prob_calibrada)}</dd></div>
              <div className="flex justify-between border-b border-borde/60 pb-1"><dt className="text-texto-suave">Cuota estimada</dt><dd className="font-semibold">{dinero(resultado.cuota_estimada)}</dd></div>
              <div className="flex justify-between"><dt className="text-texto-suave">Segmento</dt><dd className="max-w-[60%] text-right text-xs">{resultado.segmento}</dd></div>
            </dl>

            <div className="mt-4 space-y-3">
              <p className="flex items-center gap-1 text-sm font-semibold text-coral"><ArrowUpRight size={15} /> Factores que suben el riesgo</p>
              {suben.length ? suben.map((f) => <FilaFactor key={f.etiqueta} factor={f} />) : <p className="text-xs text-texto-suave">Sin factores principales.</p>}
              <p className="flex items-center gap-1 text-sm font-semibold text-verde"><ArrowDownRight size={15} /> Factores que bajan el riesgo</p>
              {bajan.length ? bajan.map((f) => <FilaFactor key={f.etiqueta} factor={f} />) : <p className="text-xs text-texto-suave">Sin factores principales.</p>}
            </div>

            <p className="mt-4 flex items-start gap-1 text-xs text-texto-suave"><Info size={13} className="mt-0.5 shrink-0" />Este resultado es orientativo: la decisión la toma el analista.</p>
            <div className="mt-3"><EtiquetaOrigen origen="oficial" texto="modelo UCI sin modificar · datos simulados" /></div>
          </div>
        ) : (
          <Aviso>
            Completa el formulario y envía la solicitud para ver la probabilidad calibrada, la banda y los factores que
            influyen en el riesgo.
          </Aviso>
        )}
      </div>
    </div>
  );
}

function FilaFactor({ factor }: { factor: Factor }) {
  const sube = factor.direccion === "sube";
  return (
    <div className="flex items-start justify-between gap-3 rounded-lg bg-fondo/50 px-3 py-2 text-xs">
      <span className="text-texto">{factor.etiqueta}</span>
      <span className={`shrink-0 font-semibold ${sube ? "text-coral" : "text-verde"}`}>
        {sube ? "+" : "−"} {numero(Math.abs(factor.contribucion), 3)}
      </span>
    </div>
  );
}
