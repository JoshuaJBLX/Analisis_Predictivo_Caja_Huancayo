import Link from "next/link";
import { Compass } from "lucide-react";
import { CLASE_BOTON, CLASE_BOTON_SECUNDARIO } from "@/components/ui";

/** Auditoría A9 (H-81): la página 404 por defecto de Next.js estaba en inglés y con fondo blanco. */
export default function PaginaNoEncontrada() {
  return (
    <div className="mx-auto max-w-xl rounded-2xl border border-borde bg-superficie p-6">
      <h1 className="flex items-center gap-2 text-2xl font-semibold text-texto">
        <Compass size={22} className="text-celeste" aria-hidden /> Página no encontrada
      </h1>
      <p className="mt-2 text-base text-texto-suave">
        La dirección no existe o el documento fue movido. Revisa el enlace o vuelve a una sección conocida.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href="/" className={CLASE_BOTON}>Ir al inicio</Link>
        <Link href="/docs" className={CLASE_BOTON_SECUNDARIO}>Ver la documentación</Link>
      </div>
    </div>
  );
}
