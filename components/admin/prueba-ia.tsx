"use client";

import { useState } from "react";
import { PlugZap, Sparkles } from "lucide-react";
import { CLASE_BOTON, Mensaje } from "@/components/ui";
import { leerRespuesta, mensajeError } from "@/components/formato";

interface Resumen {
  texto: string;
  disponible: boolean;
}

export function PruebaIA({ proveedores, modoDoble }: { proveedores: string[]; modoDoble: boolean }) {
  const [cargando, setCargando] = useState(false);
  const [respuesta, setRespuesta] = useState<Resumen | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function probar() {
    setCargando(true);
    setError(null);
    setRespuesta(null);
    try {
      const respuestaHttp = await fetch("/api/ia/resumen", { method: "POST" });
      const datos = await leerRespuesta<Resumen>(respuestaHttp);
      setRespuesta(datos);
      if (!datos.disponible) {
        setError("El proveedor no respondió: el sistema degradó a un texto informativo. El modelo ML sigue operativo.");
      }
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="space-y-3">
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <div className="rounded-lg bg-fondo/50 p-3">
          <dt className="text-xs text-texto-suave">Proveedor configurado</dt>
          <dd className="mt-1 font-semibold text-texto">
            {proveedores.length ? proveedores.join(" + ") : "Ninguno · modo degradado"}
          </dd>
        </div>
        <div className="rounded-lg bg-fondo/50 p-3">
          <dt className="text-xs text-texto-suave">LLM_MODO_DOBLE</dt>
          <dd className={`mt-1 font-semibold ${modoDoble ? "text-verde" : "text-dorado"}`}>
            {modoDoble ? "activo · dos proveedores" : "inactivo · un proveedor"}
          </dd>
        </div>
      </dl>

      <p className="text-xs text-texto-suave">
        Solo se consulta este estado de configuración. Las claves API nunca se envían al navegador ni se imprimen en
        pantalla, registros o bitácora.
      </p>

      <button type="button" onClick={probar} disabled={cargando} className={CLASE_BOTON}>
        <PlugZap size={15} aria-hidden /> {cargando ? "Probando conexión…" : "Probar conexión IA"}
      </button>

      <Mensaje texto={error} />
      {respuesta && (
        <div className="rounded-lg border border-celeste/40 bg-celeste/10 p-3 text-sm">
          <p className="flex items-center gap-2 font-semibold text-celeste">
            <Sparkles size={15} aria-hidden /> {respuesta.disponible ? "Respuesta del proveedor" : "Modo degradado"}
          </p>
          <p className="mt-2 whitespace-pre-wrap text-texto">{respuesta.texto}</p>
        </div>
      )}
    </div>
  );
}
