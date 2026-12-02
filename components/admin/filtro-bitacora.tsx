"use client";

import { Actualizando, useFiltrosUrl } from "@/components/filtros-url";
import { CLASE_INPUT } from "@/components/ui";

/** Auditoría A12 (H-37): filtro de la bitácora por acción; el servidor filtra según la URL. */
export function FiltroBitacora({ acciones, accion }: { acciones: string[]; accion: string }) {
  const { fijar, pendiente } = useFiltrosUrl();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        className={`${CLASE_INPUT} max-w-64`}
        value={accion || "todas"}
        aria-label="Filtrar la bitácora por acción"
        onChange={(e) => fijar({ accion: e.target.value })}
      >
        <option value="todas">Todas las acciones</option>
        {acciones.map((a) => (
          <option key={a} value={a}>{a.replaceAll("_", " ")}</option>
        ))}
      </select>
      <Actualizando activo={pendiente} />
    </div>
  );
}
