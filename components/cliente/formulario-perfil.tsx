"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Save } from "lucide-react";
import { Aviso, CLASE_BOTON, CLASE_INPUT, Mensaje } from "@/components/ui";
import { leerRespuesta, mensajeError } from "@/components/formato";
import { PREGUNTAS_53 } from "@/lib/perfil53";

/** Formulario 5.3 del plan: preguntas en lenguaje peruano; cada respuesta se guarda como la
 *  categoría UCI exacta que usa el modelo oficial (auditoría A2, H-34). */
export function FormularioPerfil({
  valores,
  ingreso,
  egreso,
  textoBoton = "Guardar perfil",
}: {
  valores: Record<string, string>;
  ingreso: number;
  egreso: number;
  textoBoton?: string;
}) {
  const router = useRouter();
  const [respuestas, setRespuestas] = useState<Record<string, string>>(() =>
    Object.fromEntries(PREGUNTAS_53.map((p) => {
      const actual = valores[p.feature];
      return [p.feature, p.opciones.some((o) => o.categoria === actual) ? actual : ""];
    })),
  );
  const [ingresoMensual, setIngresoMensual] = useState(ingreso > 0 ? String(ingreso) : "");
  const [egresoMensual, setEgresoMensual] = useState(egreso > 0 ? String(egreso) : "");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState<string | null>(null);

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setCargando(true);
    setError(null);
    setExito(null);
    try {
      const respuesta = await fetch("/api/cliente/perfil", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          respuestas,
          ingreso_mensual_soles: Number(ingresoMensual),
          egreso_mensual_soles: Number(egresoMensual || 0),
        }),
      });
      await leerRespuesta<{ ok: boolean }>(respuesta);
      setExito("Perfil guardado. Tus próximas solicitudes se evaluarán con estas respuestas.");
      router.refresh();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setCargando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-texto">Ingreso mensual (S/)</span>
          <input
            type="number" min={100} step={10} required inputMode="numeric"
            className={CLASE_INPUT} value={ingresoMensual}
            onChange={(e) => setIngresoMensual(e.target.value)} placeholder="Ej.: 2500"
          />
          <span className="mt-1 block text-xs text-texto-suave">Se usa para calcular qué parte de tu ingreso irá a la cuota.</span>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-texto">Gastos mensuales (S/)</span>
          <input
            type="number" min={0} step={10} inputMode="numeric"
            className={CLASE_INPUT} value={egresoMensual}
            onChange={(e) => setEgresoMensual(e.target.value)} placeholder="Ej.: 1200"
          />
        </label>
        {PREGUNTAS_53.map((p) => (
          <label key={p.feature} className="block">
            <span className="mb-1 block text-sm font-medium text-texto">{p.pregunta}</span>
            <select
              className={CLASE_INPUT}
              required
              value={respuestas[p.feature] ?? ""}
              onChange={(e) => setRespuestas((previo) => ({ ...previo, [p.feature]: e.target.value }))}
            >
              <option value="" disabled>Elige una opción</option>
              {p.opciones.map((o) => <option key={o.categoria} value={o.categoria}>{o.etiqueta}</option>)}
            </select>
            {p.ayuda && <span className="mt-1 block text-xs text-texto-suave">{p.ayuda}</span>}
          </label>
        ))}
      </div>
      <Aviso>
        Dos datos no se preguntan porque se calculan al solicitar: la parte de tu ingreso que va a la cuota y cuántos
        créditos tienes con la Caja. No preguntamos sexo, estado civil ni nacionalidad (exclusión ética del modelo).
      </Aviso>
      <Mensaje texto={error} />
      <Mensaje texto={exito} tipo="exito" />
      <button type="submit" disabled={cargando} className={CLASE_BOTON}>
        <Save size={15} aria-hidden /> {cargando ? "Guardando…" : textoBoton}
      </button>
    </form>
  );
}
