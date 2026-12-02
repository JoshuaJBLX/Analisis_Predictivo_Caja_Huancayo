"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCheck } from "lucide-react";
import { CLASE_BOTON } from "@/components/ui";
import { leerRespuesta, mensajeError } from "@/components/formato";

export function BotonMarcarLeidas({ deshabilitado }: { deshabilitado: boolean }) {
  const router = useRouter();
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function marcar() {
    setCargando(true);
    setError(null);
    try {
      const respuesta = await fetch("/api/cliente/notificaciones", { method: "POST" });
      await leerRespuesta<{ ok: boolean }>(respuesta);
      router.refresh();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button type="button" onClick={marcar} disabled={deshabilitado || cargando} className={`${CLASE_BOTON} px-3 py-1.5 text-xs`}>
        <CheckCheck size={14} aria-hidden /> {cargando ? "Marcando…" : "Marcar todo como leído"}
      </button>
      {error && <span className="text-xs text-coral-claro">{error}</span>}
    </div>
  );
}
