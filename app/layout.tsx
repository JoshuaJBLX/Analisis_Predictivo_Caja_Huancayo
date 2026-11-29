import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  LayoutDashboard,
  ShieldCheck,
  UserRound,
  Users,
  Wallet,
} from "lucide-react";
import { BotonCerrarSesion } from "@/components/boton-cerrar-sesion";
import { obtenerSesion } from "@/lib/auth";
import type { Rol } from "@/lib/types";
import "./globals.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "RiesgoScore Huancayo · Prototipo académico",
  description: "Prototipo académico de evaluación de riesgo crediticio con datos simulados.",
};

const ROL_TEXTO: Record<Rol, string> = {
  cliente: "Cliente",
  analista: "Analista",
  admin: "Administrador",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const sesion = await obtenerSesion();

  return (
    <html lang="es">
      <body className="min-h-screen bg-fondo text-texto antialiased">
        <div className="flex min-h-screen flex-col">
          <div className="bg-dorado px-4 py-2 text-center text-xs font-medium text-fondo ring-1 ring-inset ring-dorado/40 sm:text-sm">
            <span className="inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
              <AlertTriangle size={15} aria-hidden />
              PROTOTIPO ACADÉMICO · Universidad Continental · Clientes y movimientos SIMULADOS · No es un canal oficial de Caja Huancayo
            </span>
          </div>

          <header className="sticky top-0 z-20 border-b border-borde bg-fondo/95 backdrop-blur">
            <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3">
              <Link href="/" className="flex items-center gap-2 font-semibold text-texto">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-celeste text-fondo">
                  <ShieldCheck size={18} aria-hidden />
                </span>
                <span>
                  RiesgoScore <span className="text-celeste">Huancayo</span>
                </span>
              </Link>

              <nav aria-label="Navegación principal" className="flex flex-1 flex-wrap items-center gap-1 text-sm">
                <Link href="/" className="rounded-lg px-3 py-1.5 text-texto-suave hover:bg-borde/50 hover:text-texto">
                  Inicio
                </Link>
                {!sesion && (
                  <Link href="/login" className="rounded-lg px-3 py-1.5 text-texto-suave hover:bg-borde/50 hover:text-texto">
                    Acceso
                  </Link>
                )}
                {sesion?.rol === "cliente" && (
                  <Link href="/cliente" className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-texto-suave hover:bg-borde/50 hover:text-texto">
                    <Wallet size={14} aria-hidden /> Mi portal
                  </Link>
                )}
                {(sesion?.rol === "analista" || sesion?.rol === "admin") && (
                  <Link href="/analista" className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-texto-suave hover:bg-borde/50 hover:text-texto">
                    <LayoutDashboard size={14} aria-hidden /> Analista
                  </Link>
                )}
                {sesion?.rol === "admin" && (
                  <Link href="/admin" className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-texto-suave hover:bg-borde/50 hover:text-texto">
                    <Users size={14} aria-hidden /> Admin
                  </Link>
                )}
              </nav>

              <div className="flex items-center gap-3">
                {sesion ? (
                  <>
                    <div className="hidden text-right sm:block">
                      <p className="inline-flex items-center gap-1 text-xs font-medium text-texto">
                        <UserRound size={13} aria-hidden /> {sesion.nombre}
                      </p>
                      <p className="text-xs text-texto-suave">{ROL_TEXTO[sesion.rol]}</p>
                    </div>
                    <BotonCerrarSesion />
                  </>
                ) : (
                  <Link href="/login" className="inline-flex items-center gap-2 rounded-lg bg-celeste px-4 py-2 text-sm font-semibold text-fondo hover:bg-celeste/85">
                    Ingresar <ArrowRight size={14} aria-hidden />
                  </Link>
                )}
              </div>
            </div>
          </header>

          <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8">{children}</main>

          <footer className="border-t border-borde bg-superficie">
            <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-xs text-texto-suave">
              <p>
                RiesgoScore Huancayo · prototipo académico de Universidad Continental. Cifras reales y supuestos están rotulados; la operación es simulada.
              </p>
              <nav aria-label="Documentación" className="flex flex-wrap gap-3">
                <Link href="/docs" className="text-celeste hover:underline">Documentación</Link>
                <Link href="/fuentes" className="text-celeste hover:underline">Real vs simulado</Link>
                <Link href="/docs/FUENTES.md" className="text-celeste hover:underline">Fuentes</Link>
                <Link href="/docs/SUPUESTOS.md" className="text-celeste hover:underline">Supuestos</Link>
                <Link href="/docs/MODELOS.md" className="text-celeste hover:underline">Modelos</Link>
              </nav>
            </div>
          </footer>
        </div>
      </body>
    </html>
  );
}
