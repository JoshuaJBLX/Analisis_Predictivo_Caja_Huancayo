import Link from "next/link";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { DatabaseZap, Download, Layers3, LayoutDashboard, Sparkles } from "lucide-react";
import { Aviso, EtiquetaOrigen } from "@/components/ui";
import { obtenerSesion } from "@/lib/auth";
import { estadoPuestaAlDia, programarPuestaAlDia } from "@/lib/generador/ponerAlDia";
import { leerBase } from "@/lib/db/store";
import { AvisoPuestaAlDia } from "@/components/aviso-puesta-al-dia";

export const dynamic = "force-dynamic";

const ENLACES = [
  { href: "/admin", texto: "Panel", icono: LayoutDashboard },
  { href: "/admin/generar", texto: "Generar cartera", icono: DatabaseZap },
  { href: "/admin/modelos", texto: "Modelos", icono: Layers3 },
  { href: "/admin/exportar", texto: "Exportar", icono: Download },
];

export default async function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const sesion = await obtenerSesion();
  if (!sesion || sesion.rol !== "admin") redirect("/login");
  // Puesta al día automática al entrar, sin bloquear la página (H-06).
  after(() => programarPuestaAlDia());
  // A9 (H-82): ¿esta página se arma con datos de un día anterior? El aviso lo dice y se actualiza solo.
  const puesta = estadoPuestaAlDia(await leerBase());

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-2xl font-semibold text-texto">Consola de administración</p>
          <p className="mt-1 text-sm text-texto-suave">{sesion.nombre} · operaciones sobre datos simulados</p>
        </div>
        <EtiquetaOrigen origen="simulado" />
      </div>

      <nav aria-label="Navegación de administración" className="flex flex-wrap gap-2">
        {ENLACES.map(({ href, texto, icono: Icono }) => (
          <Link key={href} href={href} className="inline-flex items-center gap-1.5 rounded-lg border border-borde bg-superficie px-3 py-2 text-sm font-medium text-texto hover:border-celeste/60">
            <Icono size={15} className="text-celeste" aria-hidden /> {texto}
          </Link>
        ))}
      </nav>

      <AvisoPuestaAlDia alDiaInicial={puesta.alDia} ultimaFecha={puesta.ultimaFecha} />

      <Aviso tipo="info">
        <Sparkles size={14} className="inline" /> Las claves de los proveedores de IA se usan solo en el servidor y
        <strong> nunca se muestran en esta interfaz</strong>. Sin claves, el sistema degrada a respuestas agregadas y el
        modelo estadístico oficial continúa funcionando.
      </Aviso>

      {children}
    </div>
  );
}
