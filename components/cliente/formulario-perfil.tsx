"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Save } from "lucide-react";
import { Aviso, CLASE_BOTON, CLASE_INPUT, Mensaje } from "@/components/ui";
import { leerRespuesta, mensajeError } from "@/components/formato";

const ETIQUETAS: Record<string, string> = {
  estado_cuenta: "Estado de cuenta",
  historial_crediticio: "Historial crediticio",
  proposito: "Propósito del crédito",
  ahorro: "Ahorro",
  antiguedad_empleo: "Antigüedad laboral",
  cuota_sobre_ingreso: "Cuota sobre ingreso",
  otros_deudores: "Otros deudores",
  anios_residencia: "Años de residencia",
  patrimonio: "Patrimonio",
  otros_planes_pago: "Otros planes de pago",
  vivienda: "Vivienda",
  n_creditos_banco: "Créditos en el banco",
  tipo_empleo: "Tipo de empleo",
  dependientes: "Dependientes",
  telefono: "Teléfono",
};

export function FormularioPerfil({
  features,
  categorias,
  valores,
}: {
  features: string[];
  categorias: Record<string, string[]>;
  valores: Record<string, string>;
}) {
  const router = useRouter();
  const [formulario, setFormulario] = useState<Record<string, string>>(() =>
    Object.fromEntries(features.map((f) => [f, valores[f] ?? categorias[f]?.[0] ?? ""])),
  );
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
        body: JSON.stringify(formulario),
      });
      await leerRespuesta<{ ok: boolean }>(respuesta);
      setExito("Perfil actualizado. Las próximas solicitudes usarán estos atributos.");
      router.refresh();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setCargando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-5">
      <Aviso>
        Estos 15 campos corresponden a las variables categóricas del dataset UCI South German Credit. Las opciones
        provienen del artefacto del modelo; los cambios afectan solo a tus solicitudes simuladas futuras.
      </Aviso>
      <div className="grid gap-4 sm:grid-cols-2">
        {features.map((feature) => {
          const opciones = categorias[feature] ?? [];
          const actual = formulario[feature] ?? "";
          const lista = actual && !opciones.includes(actual) ? [actual, ...opciones] : opciones;
          return (
            <label key={feature} className="block">
              <span className="mb-1 block text-sm font-medium text-texto">{ETIQUETAS[feature] ?? feature}</span>
              <select
                className={CLASE_INPUT}
                required
                value={actual}
                onChange={(e) => setFormulario((previo) => ({ ...previo, [feature]: e.target.value }))}
              >
                {lista.map((opcion) => <option key={opcion} value={opcion}>{opcion}</option>)}
              </select>
              <span className="mt-1 block text-[11px] text-texto-suave/70">{feature}</span>
            </label>
          );
        })}
      </div>
      <Mensaje texto={error} />
      <Mensaje texto={exito} tipo="exito" />
      <button type="submit" disabled={cargando} className={CLASE_BOTON}>
        <Save size={15} aria-hidden /> {cargando ? "Guardando…" : "Guardar perfil"}
      </button>
    </form>
  );
}
