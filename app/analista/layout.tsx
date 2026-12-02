import Link from "next/link";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { ClipboardList, LayoutDashboard, ListChecks } from "lucide-react";
import { Aviso, EtiquetaOrigen } from "@/components/ui";
import { obtenerSesion } from "@/lib/auth";
import { programarPuestaAlDia } from "@/lib/generador/ponerAlDia";

export const dynamic = "force-dynamic";

const ENLACES = [
  { href: "/analista", texto: "Panel", icono: LayoutDashboard },
  { href: "/analista/solicitudes", texto: "Solicitudes", icono: ClipboardList },
  { href: "/analista/cartera", texto: "Cartera y cobranza", icono: ListChecks },
];

export default async function AnalistaLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const sesion = await obtenerSesion();
  if (!sesion || (sesion.rol !== "analista" && sesion.rol !== "admin")) redirect("/login");
  // Puesta al día automática al entrar, sin bloquear la página (H-06).
  after(() => programarPuestaAlDia());

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-texto">Estación del analista</h1>
          <p className="mt-1 text-sm text-texto-suave">{sesion.nombre} · decisiones sobre cartera simulada</p>
        </div>
        <EtiquetaOrigen origen="simulado" />
      </div>

      <nav aria-label="Navegación del analista" className="flex flex-wrap gap-2">
        {ENLACES.map(({ href, texto, icono: Icono }) => (
          <Link key={href} href={href} className="inline-flex items-center gap-1.5 rounded-lg border border-borde bg-superficie px-3 py-2 text-sm font-medium text-texto hover:border-celeste/60">
            <Icono size={15} className="text-celeste" aria-hidden /> {texto}
          </Link>
        ))}
      </nav>

      <Aviso tipo="riesgo">
        La etiqueta latente del generador existe solo en la base simulada y jamás se muestra al analista ni se usa en
        recordatorios. Las decisiones se basan en bandas, probabilidades y explicaciones verificables.
      </Aviso>

      {children}
    </div>
  );
}
