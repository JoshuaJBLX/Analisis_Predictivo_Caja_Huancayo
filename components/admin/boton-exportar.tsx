"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download, FileArchive } from "lucide-react";
import { CLASE_BOTON, Mensaje } from "@/components/ui";
import { leerRespuesta, mensajeError, numero } from "@/components/formato";

export function BotonExportar() {
  const router = useRouter();
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState<string | null>(null);

  async function exportar() {
    setCargando(true);
    setError(null);
    setExito(null);
    try {
      const respuesta = await fetch("/api/admin/exportar", { method: "POST" });
      if (!respuesta.ok) {
        await leerRespuesta(respuesta);
        return;
      }
      const blob = await respuesta.blob();
      const disposicion = respuesta.headers.get("Content-Disposition") ?? "";
      const nombre = disposicion.match(/filename="?([^";]+)"?/)?.[1] ?? "powerbi_export.zip";
      const url = URL.createObjectURL(blob);
      const enlace = document.createElement("a");
      enlace.href = url;
      enlace.download = nombre;
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();
      URL.revokeObjectURL(url);
      setExito(`Descarga iniciada: ${nombre} (${numero(Math.round(blob.size / 1024))} KB).`);
      router.refresh();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="space-y-3">
      <button type="button" onClick={exportar} disabled={cargando} className={CLASE_BOTON}>
        <Download size={15} aria-hidden /> {cargando ? "Preparando ZIP…" : "Descargar ZIP"}
      </button>
      <Mensaje texto={error} />
      {exito && (
        <p className="flex items-center gap-2 rounded-lg border border-verde/40 bg-verde/10 p-3 text-sm text-texto">
          <FileArchive size={16} className="text-verde" aria-hidden /> {exito}
        </p>
      )}
      <p className="text-xs text-texto-suave">
        El navegador guarda el archivo localmente. El evento queda registrado en la bitácora del prototipo.
      </p>
    </div>
  );
}
