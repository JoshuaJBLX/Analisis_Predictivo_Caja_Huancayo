"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyRound, Mail, UserPlus } from "lucide-react";
import { Aviso, Campo, CLASE_BOTON, CLASE_BOTON_SECUNDARIO, CLASE_INPUT, Mensaje } from "@/components/ui";
import { leerRespuesta, mensajeError } from "@/components/formato";

interface RespuestaLogin {
  ok: boolean;
  sesion: { rol: "cliente" | "analista" | "admin"; nombre: string };
}

const DESTINO: Record<string, string> = {
  cliente: "/cliente",
  analista: "/analista",
  admin: "/admin",
};

export function FormularioAcceso({ correosDemo }: { correosDemo: string[] }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [entrandoComo, setEntrandoComo] = useState<string | null>(null);

  async function entrar(url: string, cuerpo: unknown) {
    setError(null);
    const respuesta = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cuerpo),
    });
    const datos = await leerRespuesta<RespuestaLogin>(respuesta);
    router.replace(DESTINO[datos.sesion.rol] ?? "/cliente");
    router.refresh();
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setCargando(true);
    try {
      await entrar("/api/auth/login", { email, password });
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setCargando(false);
    }
  }

  /** H-32: acceso demo de un clic, sin escribir ni ver la contraseña. */
  async function entrarDemo(rol: "cliente" | "analista" | "admin") {
    setEntrandoComo(rol);
    try {
      await entrar("/api/auth/demo", { rol });
    } catch (e) {
      setError(mensajeError(e));
      setEntrandoComo(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-celeste/40 bg-celeste/10 p-4">
        <p className="text-base font-semibold text-texto">Acceso rápido de demostración</p>
        <p className="mt-1 text-sm text-texto-suave">Un clic y entras al rol elegido. No necesitas contraseña.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {([
            ["cliente", "Entrar como cliente"],
            ["analista", "Entrar como analista"],
            ["admin", "Entrar como admin"],
          ] as const).map(([rol, texto]) => (
            <button
              key={rol}
              type="button"
              onClick={() => entrarDemo(rol)}
              disabled={entrandoComo !== null || cargando}
              className={`${CLASE_BOTON} w-full`}
            >
              {entrandoComo === rol ? "Entrando…" : texto}
            </button>
          ))}
        </div>
      </div>

      <p className="text-sm font-medium text-texto-suave">O ingresa con tu cuenta de cliente:</p>
      <form onSubmit={enviar} className="space-y-4">
        <Campo etiqueta="Correo electrónico">
          <div className="relative">
            <Mail size={15} className="absolute left-3 top-3 text-texto-suave/70" aria-hidden />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={`${CLASE_INPUT} pl-9`}
              autoComplete="email"
              placeholder="nombre@correo.com"
            />
          </div>
        </Campo>
        <Campo etiqueta="Contraseña">
          <div className="relative">
            <KeyRound size={15} className="absolute left-3 top-3 text-texto-suave/70" aria-hidden />
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={`${CLASE_INPUT} pl-9`}
              autoComplete="current-password"
              placeholder="••••••••"
            />
          </div>
        </Campo>
        <Mensaje texto={error} />
        <button type="submit" disabled={cargando} className={`${CLASE_BOTON} w-full`}>
          {cargando ? "Ingresando…" : "Ingresar"}
        </button>
      </form>

      <div className="rounded-xl border border-borde bg-fondo/50 p-4">
        <p className="text-sm font-medium text-texto">Cuentas demo por rol</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {correosDemo.map((correo) => (
            <button
              key={correo}
              type="button"
              onClick={() => setEmail(correo)}
              className="rounded-full border border-celeste/40 bg-superficie px-3 py-1 text-xs font-medium text-celeste hover:bg-celeste/20"
            >
              {correo}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-texto-suave">
          Para estas cuentas usa los botones de acceso rápido de arriba. La contraseña demo solo la conoce el servidor.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-borde/60 pt-4">
        <p className="text-sm text-texto-suave">¿Aún no tienes cuenta?</p>
        <Link href="/registro" className={CLASE_BOTON_SECUNDARIO}>
          <UserPlus size={15} aria-hidden /> Crear cuenta
        </Link>
      </div>

      <Aviso tipo="alerta">
        Los accesos demo y la cartera son ficticios. El modelo oficial se muestra sin modificaciones.
      </Aviso>
    </div>
  );
}
