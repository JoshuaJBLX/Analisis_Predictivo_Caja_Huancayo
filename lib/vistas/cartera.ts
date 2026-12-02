/** Auditoría A9 (H-76): datos de «Cartera y cobranza» preparados en el servidor.
 *  Antes la página recorría la base con búsquedas anidadas y mandaba al navegador TODAS las
 *  cuotas en seguimiento y la ficha completa de TODOS los clientes (7 MB con 500 clientes).
 *  Ahora usa índices (Map) y entrega solo la página visible de la tabla, un índice liviano de
 *  clientes y la ficha del cliente elegido. Nunca incluye `destino_latente`. */
import type { Banda, Database } from "@/lib/types";
import type { Alerta } from "@/lib/alertas";
import { obtenerParametros, sumarDias } from "@/lib/config";
import { artefactoLogistica } from "@/lib/ml/artifacts";
import { probabilidadNoPago } from "@/lib/llm/probabilidad";
import { normalizar, opcionUrl, paginaUrl, paginar, textoUrl, type Pagina, type ParametrosUrl } from "@/lib/paginacion";

export const TAM_PAGINA_CARTERA = 50;
export const TAM_PAGINA_ALERTAS = 25;
export const MAX_RECORDATORIOS = 100;
export const MAX_CLIENTES_EN_LISTA = 60;

export interface CuotaCartera {
  id: string;
  clienteCodigo: string;
  clienteNombre: string;
  banda: Banda;
  prestamoId: string;
  numeroCuota: number;
  vencimiento: string;
  monto: number;
  estado: string;
  diasAtraso: number;
  recordatorioEnviadoEn?: string;
}

export const BANDAS_FILTRO = ["todas", "Bajo", "Medio", "Alto"] as const;
export const ESTADOS_FILTRO = ["todas", "pendiente", "vencida", "parcial", "pagada_tarde"] as const;
export const NIVELES_ALERTA = ["todos", "Alto", "Medio", "Bajo"] as const;

export interface FiltrosCartera {
  q: string;
  banda: (typeof BANDAS_FILTRO)[number];
  estado: (typeof ESTADOS_FILTRO)[number];
  pagina: number;
  cliente: string;
  buscarCliente: string;
  nivel: (typeof NIVELES_ALERTA)[number];
  paginaAlertas: number;
}

export function leerFiltrosCartera(parametros: ParametrosUrl): FiltrosCartera {
  return {
    q: textoUrl(parametros, "q"),
    banda: opcionUrl(parametros, "banda", BANDAS_FILTRO, "todas"),
    estado: opcionUrl(parametros, "estado", ESTADOS_FILTRO, "todas"),
    pagina: paginaUrl(parametros),
    cliente: textoUrl(parametros, "cliente", 64),
    buscarCliente: textoUrl(parametros, "buscar"),
    nivel: opcionUrl(parametros, "nivel", NIVELES_ALERTA, "todos"),
    paginaAlertas: paginaUrl(parametros, "pa"),
  };
}

export interface IndiceCliente {
  id: string;
  codigo: string;
  nombre: string;
  dniMask: string;
  region: string;
  banda: Banda;
  nPrestamos: number;
  nOpiniones: number;
}

export interface FichaCliente {
  id: string;
  codigo: string;
  nombre: string;
  dniMask: string;
  edad: number;
  region: string;
  ingresoMensual: number;
  egresoMensual: number;
  segmento: string;
  perfilUci: { clave: string; etiqueta: string; valor: string }[];
  billetera?: {
    saldo: number;
    actualizadoAl: string;
    movimientos: { id: string; fecha: string; tipo: string; monto: number; descripcion?: string }[];
  };
  prestamos: {
    id: string;
    producto: string;
    monto: number;
    estado: string;
    banda: string;
    fechaDesembolso: string;
    nCuotas: number;
    cuotasPagadas: number;
    cuotasVencidas: number;
  }[];
  solicitudes: { id: string; fecha: string; estado: string; banda: string; probCalibrada: number }[];
  opiniones: {
    id: string;
    entidadTipo: string;
    proveedor: string;
    modelo: string;
    veredicto: string;
    prob: number | null;
    confianza: string;
    factores: string[];
    explicacion: string;
    coincideConML: boolean | null;
    fecha: string;
    error?: string;
  }[];
}

function agrupar<T>(filas: T[], clave: (f: T) => string): Map<string, T[]> {
  const mapa = new Map<string, T[]>();
  for (const f of filas) {
    const k = clave(f);
    const lista = mapa.get(k);
    if (lista) lista.push(f);
    else mapa.set(k, [f]);
  }
  return mapa;
}

/** Índices de la base que comparten la tabla, la lista y la ficha (se arman una sola vez). */
export function indicesCartera(db: Database) {
  const solicitudesPorCliente = agrupar(db.solicitudes, (s) => s.cliente_id);
  for (const lista of solicitudesPorCliente.values()) lista.sort((a, b) => b.created_at.localeCompare(a.created_at));
  const opinionesPorEntidad = agrupar(db.opiniones_ia, (o) => o.entidad_id);
  return {
    prestamo: new Map(db.prestamos.map((p) => [p.id, p])),
    producto: new Map(db.productos.map((p) => [p.id, p])),
    cliente: new Map(db.clientes.map((c) => [c.id, c])),
    prestamosPorCliente: agrupar(db.prestamos, (p) => p.cliente_id),
    cuotasPorPrestamo: agrupar(db.cuotas, (c) => c.prestamo_id),
    billeteraPorCliente: new Map(db.billeteras.map((b) => [b.cliente_id, b])),
    movimientosPorBilletera: agrupar(db.movimientos, (m) => m.billetera_id),
    solicitudesPorCliente,
    opinionesPorEntidad,
  };
}

export type IndicesCartera = ReturnType<typeof indicesCartera>;

function bandaDeCliente(ix: IndicesCartera, clienteId: string): Banda {
  return ix.solicitudesPorCliente.get(clienteId)?.[0]?.banda ?? "Bajo";
}

/** Todas las cuotas en seguimiento (próximos 30 días y vencidas sin castigar), ya ordenadas:
 *  primero las vencidas y luego por fecha de vencimiento. */
export function cuotasEnSeguimiento(db: Database, ix: IndicesCartera, hoy: string): CuotaCartera[] {
  const limite = sumarDias(hoy, 30);
  // Las vencidas con más de 120 días de atraso ya están castigadas (S-21): salen del seguimiento.
  const desdeCastigo = sumarDias(hoy, -obtenerParametros().simulacion.dias_castigo);
  const hoyMs = Date.parse(`${hoy}T00:00:00Z`);
  return db.cuotas
    .filter((c) =>
      ((c.estado === "vencida" || c.estado === "parcial") && c.fecha_vencimiento >= desdeCastigo) ||
      (c.estado === "pendiente" && c.fecha_vencimiento <= limite))
    .map((c) => {
      const prestamo = ix.prestamo.get(c.prestamo_id);
      const cliente = prestamo ? ix.cliente.get(prestamo.cliente_id) : undefined;
      const atraso = Math.max(0, Math.round((hoyMs - Date.parse(`${c.fecha_vencimiento}T00:00:00Z`)) / 86_400_000));
      return {
        id: c.id,
        clienteCodigo: cliente?.codigo ?? "—",
        clienteNombre: cliente ? `${cliente.nombres} ${cliente.apellidos}` : "Cliente no encontrado",
        banda: prestamo?.banda ?? (cliente ? bandaDeCliente(ix, cliente.id) : "Bajo"),
        prestamoId: c.prestamo_id,
        numeroCuota: c.numero,
        vencimiento: c.fecha_vencimiento,
        monto: c.monto,
        estado: c.estado,
        diasAtraso: atraso,
        recordatorioEnviadoEn: c.recordatorio_enviado_en,
      };
    })
    .sort((a, b) => {
      if (a.estado === "vencida" && b.estado !== "vencida") return -1;
      if (b.estado === "vencida" && a.estado !== "vencida") return 1;
      return a.vencimiento.localeCompare(b.vencimiento);
    });
}

export function filtrarCuotas(filas: CuotaCartera[], filtros: FiltrosCartera): Pagina<CuotaCartera> {
  const q = normalizar(filtros.q);
  const visibles = filas.filter((f) =>
    (!q || normalizar(`${f.clienteCodigo} ${f.clienteNombre}`).includes(q)) &&
    (filtros.banda === "todas" || f.banda === filtros.banda) &&
    (filtros.estado === "todas" || f.estado === filtros.estado));
  return paginar(visibles, filtros.pagina, TAM_PAGINA_CARTERA);
}

/** Alertas de cobranza (≤ 7 días): una página de 25 y, aparte, hasta 100 ids sin recordatorio
 *  para el botón «Seleccionar sin recordatorio». Antes viajaban TODAS (821 con 500 clientes). */
export function paginarAlertas(alertas: Alerta[], filtros: FiltrosCartera): Pagina<Alerta> & { total: number; sinRecordatorio: string[] } {
  const visibles = alertas.filter((a) => filtros.nivel === "todos" || a.nivel === filtros.nivel);
  return {
    ...paginar(visibles, filtros.paginaAlertas, TAM_PAGINA_ALERTAS),
    total: alertas.length,
    sinRecordatorio: visibles.filter((a) => !a.recordatorio_enviado).slice(0, MAX_RECORDATORIOS).map((a) => a.cuota_id),
  };
}

/** Índice liviano de clientes (para la lista de la ficha), filtrado y con tope. */
export function indiceClientes(db: Database, ix: IndicesCartera, buscar: string): { lista: IndiceCliente[]; coincidencias: number } {
  const q = normalizar(buscar);
  const todos = db.clientes.filter((c) => !q || normalizar(`${c.codigo} ${c.nombres} ${c.apellidos} ${c.dni_mask} ${c.region}`).includes(q));
  return {
    coincidencias: todos.length,
    lista: todos.slice(0, MAX_CLIENTES_EN_LISTA).map((c) => {
      const solicitudes = ix.solicitudesPorCliente.get(c.id) ?? [];
      const nOpiniones = (ix.opinionesPorEntidad.get(c.id)?.length ?? 0) +
        solicitudes.reduce((suma, s) => suma + (ix.opinionesPorEntidad.get(s.id)?.length ?? 0), 0);
      return {
        id: c.id,
        codigo: c.codigo,
        nombre: `${c.nombres} ${c.apellidos}`,
        dniMask: c.dni_mask,
        region: c.region,
        banda: bandaDeCliente(ix, c.id),
        nPrestamos: ix.prestamosPorCliente.get(c.id)?.length ?? 0,
        nOpiniones,
      };
    }),
  };
}

/** Ficha completa de UN cliente (la que el analista eligió). */
export function fichaCliente(ix: IndicesCartera, clienteId: string): FichaCliente | null {
  const cliente = ix.cliente.get(clienteId);
  if (!cliente) return null;
  const artefacto = artefactoLogistica();
  const registro = cliente as unknown as Record<string, unknown>;
  const solicitudes = ix.solicitudesPorCliente.get(cliente.id) ?? [];
  const billetera = ix.billeteraPorCliente.get(cliente.id);
  const movimientos = billetera
    ? (ix.movimientosPorBilletera.get(billetera.id) ?? [])
      .slice()
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 6)
      .map((m) => ({ id: m.id, fecha: m.fecha, tipo: m.tipo, monto: m.monto, descripcion: m.descripcion }))
    : [];
  const opiniones = [cliente.id, ...solicitudes.map((s) => s.id)]
    .flatMap((idEntidad) => ix.opinionesPorEntidad.get(idEntidad) ?? [])
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((o) => ({
      id: o.id,
      entidadTipo: o.entidad_tipo,
      proveedor: o.proveedor,
      modelo: o.modelo,
      veredicto: o.veredicto,
      prob: probabilidadNoPago(o.veredicto, o.prob), // H-96: siempre de no pago
      confianza: o.confianza,
      factores: o.factores,
      explicacion: o.explicacion,
      coincideConML: o.coincide_con_ml,
      fecha: o.fecha,
      error: o.error,
    }));

  return {
    id: cliente.id,
    codigo: cliente.codigo,
    nombre: `${cliente.nombres} ${cliente.apellidos}`,
    dniMask: cliente.dni_mask,
    edad: cliente.edad,
    region: cliente.region,
    ingresoMensual: cliente.ingreso_mensual_soles,
    egresoMensual: cliente.egreso_mensual_soles,
    segmento: cliente.segmento,
    perfilUci: artefacto.features_categoricas.map((clave) => {
      const valor = String(registro[clave] ?? "—");
      return {
        clave,
        etiqueta: artefacto.etiquetas[`${clave}_${valor}`] ?? `${clave.replaceAll("_", " ")}: ${valor}`,
        valor,
      };
    }),
    billetera: billetera ? { saldo: billetera.saldo, actualizadoAl: billetera.actualizado_al, movimientos } : undefined,
    prestamos: (ix.prestamosPorCliente.get(cliente.id) ?? []).map((p) => {
      const cuotas = ix.cuotasPorPrestamo.get(p.id) ?? [];
      return {
        id: p.id,
        producto: ix.producto.get(p.producto_id)?.nombre ?? p.producto_id,
        monto: p.monto,
        estado: p.estado,
        banda: p.banda,
        fechaDesembolso: p.fecha_desembolso,
        nCuotas: p.n_cuotas,
        cuotasPagadas: cuotas.filter((c) => c.estado === "pagada" || c.estado === "pagada_tarde").length,
        cuotasVencidas: cuotas.filter((c) => c.estado === "vencida").length,
      };
    }),
    solicitudes: solicitudes.slice(0, 8).map((s) => ({
      id: s.id,
      fecha: s.created_at,
      estado: s.estado,
      banda: s.banda,
      probCalibrada: s.prob_calibrada,
    })),
    opiniones,
  };
}
