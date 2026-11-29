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
  const [email, setEmail] = useState(correosDemo[0] ?? "");
  const [password, setPassword] = useState("");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setCargando(true);
    setError(null);
    try {
      const respuesta = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const datos = await leerRespuesta<RespuestaLogin>(respuesta);
      router.replace(DESTINO[datos.sesion.rol] ?? "/cliente");
      router.refresh();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="space-y-5">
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
        <Campo etiqueta="Contraseña" ayuda="Contraseña demo: la que define el docente en DEMO_PASSWORD de .env.local">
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
          Contraseña demo: la que define el docente en <code className="rounded bg-superficie px-1">DEMO_PASSWORD</code> de .env.local.
          No está escrita en el código fuente.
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
