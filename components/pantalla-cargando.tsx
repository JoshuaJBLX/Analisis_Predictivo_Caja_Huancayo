import { LoaderCircle } from "lucide-react";

/** Auditoría A9 (H-81): estado de carga mientras el servidor arma una página (las del analista
 *  pueden tardar con carteras grandes). Antes no había ninguno: al hacer clic en el menú la
 *  pantalla parecía congelada hasta que llegaba la página completa. */
export function PantallaCargando({ texto = "Cargando datos de la cartera simulada…" }: { texto?: string }) {
  return (
    <div role="status" aria-live="polite" className="space-y-4">
      <p className="flex items-center gap-2 text-base text-celeste">
        <LoaderCircle size={18} className="motion-safe:animate-spin" aria-hidden /> {texto}
      </p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 rounded-2xl border border-borde bg-superficie motion-safe:animate-pulse" />
        ))}
      </div>
      <div className="h-64 rounded-2xl border border-borde bg-superficie motion-safe:animate-pulse" aria-hidden />
    </div>
  );
}
