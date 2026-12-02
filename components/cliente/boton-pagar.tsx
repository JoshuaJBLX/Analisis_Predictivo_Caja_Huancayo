"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { CLASE_BOTON } from "@/components/ui";
import { dinero, leerRespuesta, mensajeError } from "@/components/formato";

export function BotonPagar({
  cuotaId,
  monto,
  saldo,
  pagada,
}: {
  cuotaId: string;
  monto: number;
  saldo: number;
  pagada: boolean;
}) {
  const router = useRouter();
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const deshabilitado = pagada || saldo < monto || cargando;
  const motivo = pagada ? "Ya pagada" : saldo < monto ? `Saldo insuficiente (${dinero(saldo)})` : "Pagar";

  async function pagar() {
    setCargando(true);
    setError(null);
    try {
      const respuesta = await fetch("/api/cliente/pagar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cuota_id: cuotaId }),
      });
      await leerRespuesta<{ ok: boolean; saldo: number; estado: string }>(respuesta);
      router.refresh();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button type="button" onClick={pagar} disabled={deshabilitado} className={`${CLASE_BOTON} px-3 py-1.5 text-xs`}>
        <CheckCircle2 size={13} aria-hidden /> {cargando ? "Pagando…" : motivo}
      </button>
      {error && <span className="max-w-[18rem] text-right text-xs text-coral-claro">{error}</span>}
    </div>
  );
}
