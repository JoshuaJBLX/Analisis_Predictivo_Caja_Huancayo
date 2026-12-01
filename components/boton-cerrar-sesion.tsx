"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { CLASE_BOTON_SECUNDARIO } from "@/components/ui";
import { leerRespuesta, mensajeError } from "@/components/formato";

export function BotonCerrarSesion() {
  const router = useRouter();
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function cerrar() {
    setCargando(true);
    setError(null);
    try {
      const respuesta = await fetch("/api/auth/logout", { method: "POST" });
      await leerRespuesta<{ ok: boolean }>(respuesta);
      router.replace("/login");
      router.refresh();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button type="button" onClick={cerrar} disabled={cargando} className={CLASE_BOTON_SECUNDARIO}>
        <LogOut size={14} aria-hidden />
        {cargando ? "Saliendo…" : "Cerrar sesión"}
      </button>
      {error && <span className="text-xs text-coral-claro">{error}</span>}
    </div>
  );
}
