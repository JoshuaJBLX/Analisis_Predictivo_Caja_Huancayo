"use client";

import { useEffect } from "react";
import Link from "next/link";
import { RefreshCw, ServerCrash } from "lucide-react";
import { CLASE_BOTON, CLASE_BOTON_SECUNDARIO } from "@/components/ui";

/** Auditoría A9 (H-81): antes, un fallo del servidor (por ejemplo, Supabase sin respuesta)
 *  mostraba la página genérica de Next.js en inglés. Ahora se explica en español qué hacer.
 *  El detalle técnico nunca se muestra; solo el código para buscarlo en los registros. */
export default function ErrorDePagina({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const codigo = error instanceof Error && "digest" in error ? String((error as Error & { digest?: string }).digest ?? "") : "";

  return (
    <div role="alert" className="mx-auto max-w-xl rounded-2xl border border-riesgo/50 bg-riesgo/10 p-6">
      <h1 className="flex items-center gap-2 text-2xl font-semibold text-texto">
        <ServerCrash size={22} className="text-coral-claro" aria-hidden /> No se pudo cargar esta página
      </h1>
      <p className="mt-2 text-base text-texto-suave">
        Puede ser una falla momentánea de conexión con la base de datos. Espera unos segundos e inténtalo de nuevo.
        Si se repite, avisa al administrador del prototipo.
      </p>
      {codigo && <p className="mt-2 text-sm text-texto-suave">Código para el administrador: <code className="text-texto">{codigo}</code></p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={() => retry()} className={CLASE_BOTON}>
          <RefreshCw size={15} aria-hidden /> Reintentar
        </button>
        <Link href="/" className={CLASE_BOTON_SECUNDARIO}>Volver al inicio</Link>
      </div>
    </div>
  );
}
