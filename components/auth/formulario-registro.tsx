"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CLASE_BOTON, CLASE_INPUT, Campo, Mensaje } from "@/components/ui";
import { leerRespuesta, mensajeError } from "@/components/formato";
import { REGIONES_PERU } from "@/lib/regiones";

export function FormularioRegistro({ regionPorDefecto }: { regionPorDefecto: string }) {
  const router = useRouter();
  const [formulario, setFormulario] = useState({
    email: "",
    password: "",
    nombres: "",
    apellidos: "",
    fecha_nacimiento: "1990-01-01",
    region: regionPorDefecto || "Junín",
  });
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function actualizar(clave: keyof typeof formulario, valor: string) {
    setFormulario((previo) => ({ ...previo, [clave]: valor }));
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setCargando(true);
    setError(null);
    try {
      const respuesta = await fetch("/api/registro", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formulario),
      });
      await leerRespuesta<{ ok: boolean }>(respuesta);
      router.replace("/cliente");
      router.refresh();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setCargando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Nombres">
          <input className={CLASE_INPUT} required minLength={2} value={formulario.nombres} onChange={(e) => actualizar("nombres", e.target.value)} />
        </Campo>
        <Campo etiqueta="Apellidos">
          <input className={CLASE_INPUT} required minLength={2} value={formulario.apellidos} onChange={(e) => actualizar("apellidos", e.target.value)} />
        </Campo>
      </div>
      <Campo etiqueta="Correo electrónico">
        <input type="email" className={CLASE_INPUT} required value={formulario.email} onChange={(e) => actualizar("email", e.target.value)} autoComplete="email" />
      </Campo>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Contraseña" ayuda="Mínimo 8 caracteres">
          <input type="password" className={CLASE_INPUT} required minLength={8} value={formulario.password} onChange={(e) => actualizar("password", e.target.value)} autoComplete="new-password" />
        </Campo>
        <Campo etiqueta="Fecha de nacimiento">
          <input type="date" className={CLASE_INPUT} required value={formulario.fecha_nacimiento} onChange={(e) => actualizar("fecha_nacimiento", e.target.value)} />
        </Campo>
      </div>
      <Campo etiqueta="Región" ayuda="Valor supuesto por defecto; puede cambiarlo.">
        <select className={CLASE_INPUT} required value={formulario.region} onChange={(e) => actualizar("region", e.target.value)}>
          {REGIONES_PERU.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
      </Campo>
      <Mensaje texto={error} />
      <button type="submit" disabled={cargando} className={`${CLASE_BOTON} w-full`}>
        {cargando ? "Creando cuenta…" : "Crear cuenta de cliente"}
      </button>
      <p className="text-center text-sm text-texto-suave">
        ¿Ya tienes cuenta? <Link href="/login" className="font-medium text-celeste hover:underline">Ingresar</Link>
      </p>
    </form>
  );
}
