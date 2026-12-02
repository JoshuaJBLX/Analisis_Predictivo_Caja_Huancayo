"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, Delete, Wallet } from "lucide-react";
import { Aviso, CLASE_BOTON, CLASE_BOTON_SECUNDARIO, Mensaje } from "@/components/ui";
import { dinero, leerRespuesta, mensajeError } from "@/components/formato";

const MONTOS_RAPIDOS = [100, 250, 500];
const TECLAS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "borrar"];

export function FormularioRecarga({ saldoActual, minimo, maximo }: { saldoActual: number; minimo: number; maximo: number }) {
  const router = useRouter();
  const [monto, setMonto] = useState("250");
  const [paso, setPaso] = useState<"monto" | "confirmar">("monto");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState<string | null>(null);

  const valor = Number(monto);
  const valido = Number.isFinite(valor) && valor >= minimo && valor <= maximo;

  function pulsar(tecla: string) {
    setError(null);
    setExito(null);
    if (tecla === "borrar") { setMonto(""); return; }
    if (tecla === "." && monto.includes(".")) return;
    if (monto.includes(".") && monto.split(".")[1].length >= 2) return;
    setMonto((previo) => (previo === "0" ? tecla : previo + tecla).slice(0, 8));
  }

  async function confirmar() {
    if (!valido) {
      setError(`El monto debe estar entre ${dinero(minimo, 0)} y ${dinero(maximo, 0)}.`);
      return;
    }
    setCargando(true);
    setError(null);
    setExito(null);
    try {
      const respuesta = await fetch("/api/cliente/recarga", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ monto: valor }),
      });
      const datos = await leerRespuesta<{ ok: boolean; saldo: number }>(respuesta);
      setExito(`Recarga simulada confirmada. Nuevo saldo: ${dinero(datos.saldo)}`);
      setPaso("monto");
      router.refresh();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="rounded-2xl border border-celeste/40 bg-fondo/60 p-4">
      <div className="flex items-center justify-between gap-2 border-b border-borde pb-3">
        <p className="flex items-center gap-2 text-sm font-semibold text-texto"><Wallet size={16} className="text-celeste" /> Cajero simulado</p>
        <span className="rounded-full bg-verde/15 px-2 py-0.5 text-xs font-medium text-verde">Sin dinero real</span>
      </div>

      {paso === "monto" ? (
        <div className="mt-4">
          <p className="text-xs text-texto-suave">Saldo actual: {dinero(saldoActual)} · ingresa un monto de {dinero(minimo, 0)} a {dinero(maximo, 0)}.</p>
          <div className="mt-3 rounded-xl border border-borde bg-superficie px-4 py-3 text-right">
            <span className="text-sm text-texto-suave">S/</span>
            <span className="ml-2 text-3xl font-semibold tabular-nums text-texto">{monto || "0"}</span>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            {MONTOS_RAPIDOS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => { setMonto(String(m)); setError(null); }}
                className="rounded-lg border border-dorado/40 bg-dorado/10 px-2 py-2 text-sm font-semibold text-dorado hover:bg-dorado/20"
              >
                S/ {m}
              </button>
            ))}
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label="Teclado numérico del cajero simulado">
            {TECLAS.map((tecla) => (
              <button
                key={tecla}
                type="button"
                onClick={() => pulsar(tecla)}
                className="flex h-11 items-center justify-center rounded-lg border border-borde bg-superficie text-lg font-semibold text-texto transition hover:border-celeste/60 hover:bg-borde/50"
                aria-label={tecla === "borrar" ? "Borrar" : tecla}
              >
                {tecla === "borrar" ? <Delete size={18} /> : tecla}
              </button>
            ))}
          </div>

          <Mensaje texto={error} />
          <button
            type="button"
            disabled={!valido}
            onClick={() => setPaso("confirmar")}
            className={`${CLASE_BOTON} mt-4 w-full`}
          >
            Continuar <CheckCircle2 size={15} aria-hidden />
          </button>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          <p className="text-sm text-texto-suave">Confirma la operación simulada antes de enviarla.</p>
          <div className="rounded-xl border border-celeste/40 bg-celeste/10 p-4">
            <p className="text-xs uppercase tracking-wide text-texto-suave">Monto a recargar</p>
            <p className="mt-1 text-3xl font-semibold text-celeste">{dinero(valor)}</p>
            <p className="mt-2 text-sm text-texto">Saldo resultante estimado: {dinero(saldoActual + valor)}</p>
          </div>
          <Mensaje texto={error} />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={confirmar} disabled={cargando} className={`${CLASE_BOTON} flex-1`}>
              {cargando ? "Confirmando…" : "Confirmar recarga"}
            </button>
            <button type="button" onClick={() => setPaso("monto")} disabled={cargando} className={CLASE_BOTON_SECUNDARIO}>
              <ArrowLeft size={15} aria-hidden /> Volver
            </button>
          </div>
        </div>
      )}

      <Mensaje texto={exito} tipo="exito" />
      <div className="mt-4"><Aviso>El cajero, el saldo y el comprobante son ficticios. No se realiza ningún cobro.</Aviso></div>
    </div>
  );
}
