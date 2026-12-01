"use client";

import { useState } from "react";
import { PlugZap, Sparkles } from "lucide-react";
import { CLASE_BOTON, Mensaje } from "@/components/ui";
import { leerRespuesta, mensajeError } from "@/components/formato";

interface Resumen {
  texto: string;
  disponible: boolean;
}

export interface CupoIA {
  modelos: { openrouter: string; gemini: string };
  proveedores: { nombre: string; configurado: boolean; usadas: number; limite: number }[];
  consultasHoy: number;
  consultasLimite: number;
  opinionesGuardadas: number;
}

export function PruebaIA({ proveedores, modoDoble, cupo }: { proveedores: string[]; modoDoble: boolean; cupo: CupoIA }) {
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

      {/* Auditoría A6 (H-10): cupo usado hoy. Cada pedido real al proveedor queda en la bitácora. */}
      <div className="overflow-x-auto rounded-lg border border-borde">
        <table className="tabla-datos w-full text-left text-sm">
          <caption className="px-3 pt-2 text-left text-xs font-semibold uppercase tracking-wide text-texto-suave">Cupo de hoy (hora de Lima)</caption>
          <thead className="text-xs text-texto-suave">
            <tr className="border-b border-borde">
              <th className="px-3 py-2">Proveedor</th>
              <th className="px-3 py-2">Modelo</th>
              <th className="px-3 py-2">Pedidos hoy</th>
            </tr>
          </thead>
          <tbody>
            {cupo.proveedores.map((p) => (
              <tr key={p.nombre} className="border-b border-borde/60 last:border-0">
                <td className="px-3 py-2 font-medium">{p.nombre}{p.configurado ? "" : " · sin clave"}</td>
                <td className="px-3 py-2 text-xs">
                  {(p.nombre === "OpenRouter" ? cupo.modelos.openrouter : cupo.modelos.gemini).split(" → ").map((m, i) => (
                    <span key={m} className="block break-all">{i > 0 ? `respaldo: ${m}` : m}</span>
                  ))}
                </td>
                <td className={`px-3 py-2 font-semibold ${p.usadas >= p.limite ? "text-coral-claro" : "text-texto"}`}>
                  {p.usadas} / {p.limite}{p.usadas >= p.limite ? " · agotado" : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="px-3 pb-2 text-xs text-texto-suave">
          Consultas a la IA de toda la demo hoy: {cupo.consultasHoy} / {cupo.consultasLimite}. Opiniones guardadas para el
          modo demo: {cupo.opinionesGuardadas} solicitudes o clientes. OpenRouter :free permite 50 pedidos por día sin
          créditos; el límite de Gemini se ve en AI Studio y aquí se usa un tope interno.
        </p>
      </div>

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
