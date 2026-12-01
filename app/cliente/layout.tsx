import Link from "next/link";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { Bell, CreditCard, FileText, LayoutDashboard, UserRound, Wallet } from "lucide-react";
import { EtiquetaOrigen, Aviso } from "@/components/ui";
import { obtenerSesion } from "@/lib/auth";
import { estadoPuestaAlDia, programarPuestaAlDia } from "@/lib/generador/ponerAlDia";
import { leerBase } from "@/lib/db/store";
import { AvisoPuestaAlDia } from "@/components/aviso-puesta-al-dia";

export const dynamic = "force-dynamic";

const ENLACES = [
  { href: "/cliente", texto: "Resumen", icono: LayoutDashboard },
  { href: "/cliente/billetera", texto: "Billetera", icono: Wallet },
  { href: "/cliente/solicitar", texto: "Solicitar crédito", icono: CreditCard },
  { href: "/cliente/cuotas", texto: "Mis cuotas", icono: FileText },
  { href: "/cliente/perfil", texto: "Mi perfil UCI", icono: UserRound },
  { href: "/cliente/notificaciones", texto: "Notificaciones", icono: Bell },
];

export default async function ClienteLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const sesion = await obtenerSesion();
  if (!sesion || sesion.rol !== "cliente") redirect("/login");
  // Puesta al día automática al entrar, sin bloquear la página (H-06).
  after(() => programarPuestaAlDia());
  // A9 (H-82): ¿esta página se arma con datos de un día anterior? El aviso lo dice y se actualiza solo.
  const puesta = estadoPuestaAlDia(await leerBase());

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xl font-semibold text-texto">Hola, {sesion.nombre}</p>
          <p className="mt-1 text-sm text-texto-suave">Portal del cliente · datos simulados</p>
        </div>
        <EtiquetaOrigen origen="simulado" />
      </div>

      <nav aria-label="Navegación del portal" className="flex flex-wrap gap-2">
        {ENLACES.map(({ href, texto, icono: Icono }) => (
          <Link
            key={href}
            href={href}
            className="inline-flex items-center gap-1.5 rounded-lg border border-borde bg-superficie px-3 py-2 text-sm font-medium text-texto shadow-sm hover:border-celeste/60 hover:text-celeste"
          >
            <Icono size={15} aria-hidden /> {texto}
          </Link>
        ))}
      </nav>

      <AvisoPuestaAlDia alDiaInicial={puesta.alDia} ultimaFecha={puesta.ultimaFecha} />

      <Aviso>
        Tu billetera, tus solicitudes y tus cuotas son ejemplos generados para la demostración. Los pagos no mueven dinero real.
      </Aviso>

      {children}
    </div>
  );
}
