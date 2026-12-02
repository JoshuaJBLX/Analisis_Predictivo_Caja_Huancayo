"use client";

/** Auditoría A9 (H-76, H-77): filtros y paginación guardados en la URL. El servidor arma solo
 *  la página pedida; mientras llega, `pendiente` permite mostrar «Actualizando…» sin congelar
 *  la pantalla (la navegación va dentro de una transición de React). */
import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { CLASE_BOTON_SECUNDARIO } from "@/components/ui";
import { numero } from "@/components/formato";

type Cambios = Record<string, string | number | null>;

export function useFiltrosUrl() {
  const router = useRouter();
  const ruta = usePathname();
  const actuales = useSearchParams();
  const [pendiente, iniciar] = useTransition();

  /** Cambia parámetros de la URL. Si no se toca `pagina`, vuelve a la página 1 (salvo que
   *  `conservarPagina` lo pida, por ejemplo al elegir otro cliente en la ficha). */
  function fijar(cambios: Cambios, { conservarPagina = false } = {}) {
    const siguiente = new URLSearchParams(actuales.toString());
    for (const [clave, valor] of Object.entries(cambios)) {
      const esPagina = clave === "pagina" || clave === "pa";
      if (valor === null || valor === "" || valor === "todas" || valor === "todos" || (esPagina && Number(valor) <= 1)) siguiente.delete(clave);
      else siguiente.set(clave, String(valor));
    }
    if (!("pagina" in cambios) && !conservarPagina) siguiente.delete("pagina");
    const consulta = siguiente.toString();
    iniciar(() => router.replace(consulta ? `${ruta}?${consulta}` : ruta, { scroll: false }));
  }

  return { fijar, pendiente };
}

/** Campo de búsqueda que espera a que la persona deje de escribir antes de pedir datos. */
export function BusquedaUrl({
  valor,
  alCambiar,
  etiqueta,
  placeholder,
  className,
}: {
  valor: string;
  alCambiar: (texto: string) => void;
  etiqueta: string;
  placeholder: string;
  className: string;
}) {
  const [texto, setTexto] = useState(valor);
  const ultimo = useRef(valor);
  const alCambiarRef = useRef(alCambiar);
  useEffect(() => { alCambiarRef.current = alCambiar; });

  useEffect(() => {
    if (texto.trim() === ultimo.current) return;
    const espera = setTimeout(() => {
      ultimo.current = texto.trim();
      alCambiarRef.current(texto.trim());
    }, 350);
    return () => clearTimeout(espera);
  }, [texto]);

  return (
    <input
      type="search"
      className={className}
      placeholder={placeholder}
      aria-label={etiqueta}
      value={texto}
      maxLength={60}
      onChange={(e) => setTexto(e.target.value)}
    />
  );
}

/** Controles «Anterior / Siguiente» con el número de página. */
export function Paginacion({
  pagina,
  paginas,
  filtradas,
  unidad,
  alCambiar,
  deshabilitado = false,
}: {
  pagina: number;
  paginas: number;
  filtradas: number;
  unidad: string;
  alCambiar: (pagina: number) => void;
  deshabilitado?: boolean;
}) {
  if (paginas <= 1) return null;
  return (
    <nav aria-label={`Páginas de ${unidad}`} className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-texto-suave">
        Página <strong className="text-texto">{numero(pagina)}</strong> de {numero(paginas)} · {numero(filtradas)} {unidad}
      </p>
      <div className="flex gap-2">
        <button type="button" className={CLASE_BOTON_SECUNDARIO} disabled={deshabilitado || pagina <= 1} onClick={() => alCambiar(pagina - 1)}>
          <ChevronLeft size={15} aria-hidden /> Anterior
        </button>
        <button type="button" className={CLASE_BOTON_SECUNDARIO} disabled={deshabilitado || pagina >= paginas} onClick={() => alCambiar(pagina + 1)}>
          Siguiente <ChevronRight size={15} aria-hidden />
        </button>
      </div>
    </nav>
  );
}

/** Aviso accesible mientras llega la nueva página. */
export function Actualizando({ activo, texto = "Actualizando…" }: { activo: boolean; texto?: string }) {
  return (
    <p role="status" aria-live="polite" className={`text-sm text-celeste ${activo ? "" : "sr-only"}`}>
      {activo ? texto : ""}
    </p>
  );
}
