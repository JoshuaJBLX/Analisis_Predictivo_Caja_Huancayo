"use client";

import { useState, type FormEvent } from "react";
import { Bot, MessageSquare, Send, Sparkles } from "lucide-react";
import { Aviso, CLASE_BOTON, CLASE_BOTON_SECUNDARIO, CLASE_INPUT, Mensaje } from "@/components/ui";
import { leerRespuesta, mensajeError } from "@/components/formato";

interface ResumenIA { texto: string; disponible: boolean }
interface ChatIA { ok: boolean; texto: string; descripcion: string; datos: unknown }

const SUGERENCIAS = [
  "¿Cuántas cuotas vencen en los próximos 7 días?",
  "Muéstrame los clientes de banda Alta",
  "¿Cuál es la mora actual?",
];

export function PanelIA() {
  const [resumen, setResumen] = useState<string | null>(null);
  const [cargandoResumen, setCargandoResumen] = useState(false);
  const [mensaje, setMensaje] = useState(SUGERENCIAS[0]);
  const [chat, setChat] = useState<ChatIA | null>(null);
  const [cargandoChat, setCargandoChat] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function generarResumen() {
    setCargandoResumen(true);
    setError(null);
    try {
      const respuesta = await fetch("/api/ia/resumen", { method: "POST" });
      const datos = await leerRespuesta<ResumenIA>(respuesta);
      setResumen(datos.texto);
      if (!datos.disponible) setError("IA generativa no disponible: el panel muestra solo datos agregados del prototipo.");
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setCargandoResumen(false);
    }
  }

  async function preguntar(evento?: FormEvent<HTMLFormElement>, texto?: string) {
    evento?.preventDefault();
    const pregunta = (texto ?? mensaje).trim();
    if (pregunta.length < 3) { setError("Escribe una pregunta de al menos 3 caracteres."); return; }
    setCargandoChat(true);
    setError(null);
    try {
      const respuesta = await fetch("/api/ia/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mensaje: pregunta }),
      });
      const datos = await leerRespuesta<ChatIA>(respuesta);
      setChat(datos);
      setMensaje(pregunta);
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setCargandoChat(false);
    }
  }

  return (
    <div className="space-y-5">
      <Aviso tipo="alerta">
        La IA generativa es <strong>opcional</strong>. Sin claves configuradas el sistema degrada con aviso y el modelo ML
        estadístico sigue funcionando. Nunca sustituye al criterio del analista.
      </Aviso>

      <div className="rounded-xl border border-borde bg-fondo/50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 text-base font-semibold text-texto"><Sparkles size={17} className="text-dorado" /> Informe de cartera</p>
            <p className="mt-1 text-sm text-texto-suave">Resumen de los KPIs simulados. Puede no estar disponible.</p>
          </div>
          <button type="button" onClick={generarResumen} disabled={cargandoResumen} className={CLASE_BOTON}>
            <Bot size={15} aria-hidden /> {cargandoResumen ? "Generando…" : "Generar informe IA"}
          </button>
        </div>
        {resumen && <p className="mt-4 whitespace-pre-wrap rounded-lg border border-celeste/30 bg-celeste/10 p-3 text-sm text-texto">{resumen}</p>}
      </div>

      <div className="rounded-xl border border-borde bg-fondo/50 p-4">
        <p className="flex items-center gap-2 text-base font-semibold text-texto"><MessageSquare size={17} className="text-celeste" /> Consultas guiadas</p>
        <p className="mt-1 text-sm text-texto-suave">El asistente traduce preguntas a consultas seguras sobre la base simulada.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {SUGERENCIAS.map((s) => (
            <button key={s} type="button" onClick={() => preguntar(undefined, s)} disabled={cargandoChat} className={CLASE_BOTON_SECUNDARIO}>
              {s}
            </button>
          ))}
        </div>
        <form onSubmit={preguntar} className="mt-4 flex flex-wrap gap-2">
          <input className={CLASE_INPUT + " flex-1"} value={mensaje} onChange={(e) => setMensaje(e.target.value)} placeholder="Escribe tu pregunta…" aria-label="Pregunta para el asistente de IA" maxLength={300} />
          <button type="submit" disabled={cargandoChat} className={CLASE_BOTON}>
            <Send size={15} aria-hidden /> {cargandoChat ? "Consultando…" : "Preguntar"}
          </button>
        </form>
        {chat && (
          <div className="mt-4 space-y-2 rounded-lg border border-borde bg-superficie p-3 text-sm">
            <p className="text-texto">{chat.texto}</p>
            <p className="text-xs text-celeste">{chat.descripcion}</p>
            <pre className="max-h-56 overflow-auto rounded bg-fondo p-2 text-xs text-texto-suave">{JSON.stringify(chat.datos, null, 2)}</pre>
          </div>
        )}
      </div>

      <Mensaje texto={error} />
    </div>
  );
}
