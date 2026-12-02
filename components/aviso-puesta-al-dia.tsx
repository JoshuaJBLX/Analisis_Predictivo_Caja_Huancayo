"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, LoaderCircle } from "lucide-react";
import { fechaCorta } from "@/components/formato";

type Fase = "al_dia" | "actualizando" | "demorado" | "listo";

const INTERVALO_MS = 3_000;
const MAX_CONSULTAS = 40; // ≈ 2 minutos

/** Auditoría A9 (H-82): la primera visita del día pone la cartera al día con `after()`, sin
 *  bloquear la página; pero antes no se avisaba nada y la pantalla mostraba en silencio los
 *  datos del día anterior. El diseño de cada rol indica si la página se armó con datos
 *  atrasados (`alDiaInicial`); en ese caso este aviso lo dice, deja seguir trabajando,
 *  consulta el estado cada 3 s y, al terminar, recarga los datos (router.refresh). */
export function AvisoPuestaAlDia({ alDiaInicial, ultimaFecha }: { alDiaInicial: boolean; ultimaFecha: string }) {
  const router = useRouter();
  const [fase, setFase] = useState<Fase>(alDiaInicial ? "al_dia" : "actualizando");

  useEffect(() => {
    if (alDiaInicial) return;
    let vivo = true;
    let espera: ReturnType<typeof setTimeout> | undefined;
    let consultas = 0;

    async function consultar() {
      consultas += 1;
      try {
        const respuesta = await fetch("/api/sistema/puesta-al-dia", { cache: "no-store" });
        if (!vivo) return;
        if (respuesta.ok) {
          const datos = (await respuesta.json()) as { alDia: boolean };
          if (!vivo) return;
          if (datos.alDia) {
            setFase("listo");
            router.refresh();
            return;
          }
        }
      } catch {
        // Sin conexión momentánea: se vuelve a intentar en el siguiente ciclo.
      }
      if (!vivo) return;
      if (consultas >= MAX_CONSULTAS) setFase("demorado");
      else espera = setTimeout(consultar, INTERVALO_MS);
    }

    espera = setTimeout(consultar, 1_000);
    return () => {
      vivo = false;
      if (espera) clearTimeout(espera);
    };
  }, [alDiaInicial, router]);

  // El aviso de «listo» se oculta solo después de unos segundos.
  useEffect(() => {
    if (fase !== "listo") return;
    const ocultar = setTimeout(() => setFase("al_dia"), 6_000);
    return () => clearTimeout(ocultar);
  }, [fase]);

  if (fase === "al_dia") return <p role="status" aria-live="polite" className="sr-only" />;
  if (fase === "listo") {
    return (
      <p role="status" aria-live="polite" className="flex items-center gap-2 rounded-xl border border-verde/40 bg-verde/10 px-3 py-2 text-sm text-texto">
        <CheckCircle2 size={16} className="shrink-0 text-verde" aria-hidden /> La cartera ya está al día con la fecha de hoy. Los datos de esta página se actualizaron.
      </p>
    );
  }
  return (
    <p role="status" aria-live="polite" className="flex items-start gap-2 rounded-xl border border-celeste/40 bg-celeste/10 px-3 py-2 text-sm text-texto">
      {fase === "actualizando" ? (
        <>
          <LoaderCircle size={16} className="mt-0.5 shrink-0 text-celeste motion-safe:animate-spin" aria-hidden />
          <span>
            Poniendo la cartera al día con la fecha de hoy (última fecha procesada: {fechaCorta(ultimaFecha)}). Puedes seguir
            usando la aplicación; los datos se actualizarán solos al terminar.
          </span>
        </>
      ) : (
        <span>
          La puesta al día está tardando más de lo normal (última fecha procesada: {fechaCorta(ultimaFecha)}). Puedes seguir
          trabajando; el administrador puede usar «Poner al día» en su panel.
        </span>
      )}
    </p>
  );
}
