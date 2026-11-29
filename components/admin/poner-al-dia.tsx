"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { CLASE_BOTON, Mensaje } from "@/components/ui";
import { fechaCorta, leerRespuesta, mensajeError, numero } from "@/components/formato";

interface Resultado {
  ok: boolean;
  procesados: number;
  pendientes: number;
  desde?: string;
  hasta?: string;
  mensaje: string;
}

export function PonerAlDia({ ultimaFecha }: { ultimaFecha?: string }) {
  const router = useRouter();
  const [cargando, setCargando] = useState(false);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function ejecutar() {
    setCargando(true);
    setError(null);
    setResultado(null);
    try {
      const respuesta = await fetch("/api/sistema/puesta-al-dia", { method: "POST" });
      const datos = await leerRespuesta<Resultado>(respuesta);
      if (!datos.ok) throw new Error(datos.mensaje || "No se pudo actualizar la cartera");
      setResultado(datos);
      router.refresh();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-texto-suave">
        Última fecha procesada: <strong className="text-texto">{fechaCorta(ultimaFecha)}</strong>. La operación avanza
        la cartera día por día, calcula KPIs y genera notificaciones; es idempotente.
      </p>
      <button type="button" onClick={ejecutar} disabled={cargando} className={CLASE_BOTON}>
        <RefreshCw size={15} aria-hidden /> {cargando ? "Actualizando…" : "Poner al día"}
      </button>
      <Mensaje texto={error} />
      {resultado && (
        <div className="rounded-lg border border-verde/40 bg-verde/10 p-3 text-sm text-texto">
          <p className="font-semibold text-verde">{resultado.mensaje}</p>
          <p className="mt-1 text-xs text-texto-suave">
            {numero(resultado.procesados)} días procesados
            {resultado.desde && ` · desde ${fechaCorta(resultado.desde)}`}
            {resultado.hasta && ` hasta ${fechaCorta(resultado.hasta)}`}
            {resultado.pendientes > 0 && ` · ${numero(resultado.pendientes)} pendientes (nueva llamada)`}
          </p>
        </div>
      )}
    </div>
  );
}
