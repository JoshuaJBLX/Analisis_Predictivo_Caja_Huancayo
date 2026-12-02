/** Auditoría A9 (H-77): datos de la bandeja de solicitudes preparados en el servidor.
 *  Antes la página buscaba cliente y producto recorriendo las tablas por cada solicitud y
 *  mandaba TODAS las tarjetas al navegador (5,8 MB con 500 clientes). Ahora usa índices,
 *  envía solo los 3 factores que suben y los 3 que bajan, y una página de 20 solicitudes.
 *  Proyección explícita: nunca se envía `destino_latente`. */
import type { Banda, Database, FactorExplicacion } from "@/lib/types";
import { normalizar, opcionUrl, paginaUrl, paginar, textoUrl, type Pagina, type ParametrosUrl } from "@/lib/paginacion";

export const TAM_PAGINA_SOLICITUDES = 20;
export const ESTADOS_SOLICITUD = ["todas", "pendiente", "observada", "aprobada", "rechazada"] as const;

const ORDEN: Record<string, number> = { pendiente: 0, observada: 1, aprobada: 2, rechazada: 3 };

export interface FiltrosSolicitudes {
  q: string;
  estado: (typeof ESTADOS_SOLICITUD)[number];
  pagina: number;
}

export function leerFiltrosSolicitudes(parametros: ParametrosUrl): FiltrosSolicitudes {
  return {
    q: textoUrl(parametros, "q"),
    estado: opcionUrl(parametros, "estado", ESTADOS_SOLICITUD, "todas"),
    pagina: paginaUrl(parametros),
  };
}

export interface FilaSolicitud {
  id: string;
  clienteId: string;
  clienteCodigo: string;
  clienteNombre: string;
  clienteEdad: number;
  clienteRegion: string;
  productoNombre: string;
  monto: number;
  cuotaEstimada: number;
  plazoMeses: number;
  frecuencia: string;
  banda: Banda;
  segmento: string;
  probBruta: number;
  probCalibrada: number;
  factores: FactorExplicacion[];
  estado: string;
  motivo?: string;
  createdAt: string;
}

/** Los factores que se muestran: los 3 que más suben y los 3 que más bajan el riesgo. */
function factoresVisibles(factores: FactorExplicacion[] | undefined): FactorExplicacion[] {
  const lista = factores ?? [];
  return [
    ...lista.filter((f) => f.direccion === "sube").slice(0, 3),
    ...lista.filter((f) => f.direccion === "baja").slice(0, 3),
  ];
}

export function bandejaSolicitudes(db: Database, filtros: FiltrosSolicitudes): Pagina<FilaSolicitud> & { total: number; porEstado: Record<string, number> } {
  const clientes = new Map(db.clientes.map((c) => [c.id, c]));
  const productos = new Map(db.productos.map((p) => [p.id, p]));
  const q = normalizar(filtros.q);
  const porEstado: Record<string, number> = { pendiente: 0, observada: 0, aprobada: 0, rechazada: 0 };
  const visibles = db.solicitudes
    .filter((s) => {
      porEstado[s.estado] = (porEstado[s.estado] ?? 0) + 1;
      if (filtros.estado !== "todas" && s.estado !== filtros.estado) return false;
      if (!q) return true;
      const c = clientes.get(s.cliente_id);
      return normalizar(`${c?.codigo ?? ""} ${c?.nombres ?? ""} ${c?.apellidos ?? ""} ${c?.region ?? ""}`).includes(q);
    })
    .sort((a, b) => ((ORDEN[a.estado] ?? 9) - (ORDEN[b.estado] ?? 9)) || b.created_at.localeCompare(a.created_at));
  const pagina = paginar(visibles, filtros.pagina, TAM_PAGINA_SOLICITUDES);
  return {
    ...pagina,
    total: db.solicitudes.length,
    porEstado,
    filas: pagina.filas.map((s) => {
      const cliente = clientes.get(s.cliente_id);
      return {
        id: s.id,
        clienteId: s.cliente_id,
        clienteCodigo: cliente?.codigo ?? "—",
        clienteNombre: cliente ? `${cliente.nombres} ${cliente.apellidos}` : "Cliente no encontrado",
        clienteEdad: cliente?.edad ?? 0,
        clienteRegion: cliente?.region ?? "—",
        productoNombre: productos.get(s.producto_id)?.nombre ?? s.producto_id,
        monto: s.monto,
        cuotaEstimada: s.cuota_estimada,
        plazoMeses: s.plazo_meses,
        frecuencia: s.frecuencia,
        banda: s.banda as Banda,
        segmento: s.segmento,
        probBruta: s.prob_riesgo_bruta,
        probCalibrada: s.prob_calibrada,
        factores: factoresVisibles(s.factores as FactorExplicacion[] | undefined),
        estado: s.estado,
        motivo: s.motivo,
        createdAt: s.created_at,
      };
    }),
  };
}
