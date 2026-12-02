import { hoyLima, obtenerParametros, sumarDias } from "@/lib/config";
import { estadoDelSistema, id, leerBase, mutarBase } from "@/lib/db/store";
import { clavePrestamo, crearPrng, cuotaDeFalla, semillaDesde } from "@/lib/generador/prng";
import { calcularKpiDiario, estadoPrestamo, recalcularKpisHistorico, VERSION_KPI } from "@/lib/generador/kpis";
import { cronograma, redondear } from "@/lib/generador/amortizacion";
import { DESCRIPCION_EGRESO, DESCRIPCION_INGRESO, DESCRIPCION_USO, movimientoReinversion } from "@/lib/generador/billetera";
import { calcularCuota, calibrar, factoresTop, perfilDesdeCliente, predecir, segmentar } from "@/lib/ml/predict";
import { montoUCIDesdeSoles } from "@/lib/ml/montos";
import { categoriaCreditosBanco } from "@/lib/perfil53";
import type { Cuota, Database, Movimiento, Prestamo, Solicitud } from "@/lib/types";

function diasEntre(desde: string, hasta: string): number {
  return Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / 86400000);
}

export interface ResultadoPuestaAlDia {
  ok: boolean;
  procesados: number;
  pendientes: number;
  desde?: string;
  hasta?: string;
  mensaje: string;
}

/** Auditoría A9 (H-82): ¿falta poner la cartera al día? Lo usan la puesta automática y el aviso
 *  de la interfaz («Poniendo la cartera al día…»), con la MISMA condición. */
export function estadoPuestaAlDia(db: Database): { alDia: boolean; ultimaFecha: string; hoy: string } {
  const hoy = hoyLima();
  if (db.estado_sistema.length === 0 || db.clientes.length === 0) return { alDia: true, ultimaFecha: hoy, hoy };
  const estado = estadoDelSistema(db);
  return {
    alDia: estado.ultima_fecha_procesada >= hoy && estado.version_kpi === VERSION_KPI,
    ultimaFecha: estado.ultima_fecha_procesada,
    hoy,
  };
}

/** H-06 · Puesta al día automática "al entrar" (plan, sección 2 y Prompt 6).
 *  Se llama con `after()` desde los layouts de cada rol: corre DESPUÉS de enviar la
 *  página, así que no congela la pantalla. Si la cartera ya está al día no escribe
 *  nada; si faltan días, procesa lotes hasta terminar o hasta agotar el presupuesto
 *  de tiempo (la siguiente visita continúa donde quedó). */
export async function programarPuestaAlDia(presupuestoMs = 45_000): Promise<void> {
  try {
    await ejecutarPuestaAlDia(presupuestoMs);
  } catch (error) {
    // Nunca rompe la navegación: el admin puede reintentarlo con "Poner al día ahora".
    console.error("[puesta al día automática]", error);
  }
}

export interface ResumenPuestaAlDia {
  lotes: number;
  procesados: number;
  pendientes: number;
  alDia: boolean;
  ultimaFecha: string;
  mensaje: string;
}

/** Procesa lotes de días (máx. 10 lotes de 60 días) hasta poner la cartera al día o hasta
 *  agotar el presupuesto de tiempo. La usan la visita (45 s, dentro de `after()`) y la tarea
 *  diaria de Vercel (auditoría A10, `/api/sistema/cron`, 240 s < 300 s del plan Hobby). */
export async function ejecutarPuestaAlDia(presupuestoMs: number): Promise<ResumenPuestaAlDia> {
  const inicio = Date.now();
  let lotes = 0;
  let procesados = 0;
  let pendientes = 0;
  let mensaje = "La cartera ya estaba al día";
  if (!estadoPuestaAlDia(await leerBase()).alDia) {
    while (lotes < 10 && Date.now() - inicio < presupuestoMs) {
      const r = await ponerAlDia();
      lotes += 1;
      procesados += r.procesados;
      pendientes = r.pendientes;
      mensaje = r.mensaje;
      if (!r.ok || r.pendientes === 0) break;
    }
  }
  const final = estadoPuestaAlDia(await leerBase());
  return { lotes, procesados, pendientes, alDia: final.alDia, ultimaFecha: final.ultimaFecha, mensaje };
}

/** Avanza la cartera día a día hasta hoy. Idempotente, con bloqueo y procesamiento por lotes. */
export async function ponerAlDia(maxDiasPorLote = 60): Promise<ResultadoPuestaAlDia> {
  return mutarBase((db) => {
    const estado = db.estado_sistema[0];
    if (!estado) return { ok: false, procesados: 0, pendientes: 0, mensaje: "No hay estado del sistema" };
    if (estado.lock && estado.lock_adquirido_en &&
        Date.now() - Date.parse(estado.lock_adquirido_en) < 5 * 60 * 1000) {
      return { ok: true, procesados: 0, pendientes: 0, mensaje: "Otra actualización está en curso" };
    }
    estado.lock = true;
    estado.lock_adquirido_en = new Date().toISOString();
    try {
      const hoy = hoyLima();
      // H-21: si kpi_diario se calculó con una definición anterior, se recalcula todo el
      // histórico con la vigente (idempotente: una vez marcado, no se repite).
      let recalculado = false;
      if (estado.version_kpi !== VERSION_KPI) {
        if (db.kpi_diario.length > 0) {
          recalcularKpisHistorico(db, obtenerParametros().fecha_inicio, estado.ultima_fecha_procesada);
          db.bitacora.push({
            id: id(), usuario_id: "sistema", accion: "recalcular_kpis", entidad: VERSION_KPI,
            detalle: `KPI diarios recalculados con la definición ${VERSION_KPI} (plan 4.3)`,
            fecha: new Date().toISOString(), created_at: new Date().toISOString(),
          });
          recalculado = true;
        }
        estado.version_kpi = VERSION_KPI;
      }
      const hayDias = sumarDias(estado.ultima_fecha_procesada, 1) <= hoy;
      if (!hayDias) {
        return {
          ok: true, procesados: 0, pendientes: 0,
          mensaje: recalculado ? "KPI recalculados; datos al día de hoy" : "Datos al día de hoy",
        };
      }
      const { procesados: procesar, pendientes, desde, ultimo } = avanzarHasta(db, hoy, maxDiasPorLote);

      db.bitacora.push({
        id: id(), usuario_id: "sistema", accion: "poner_al_dia", entidad: ultimo,
        detalle: `${procesar} días procesados · ${pendientes} pendientes`,
        fecha: new Date().toISOString(), created_at: new Date().toISOString(),
      });
      return {
        ok: true, procesados: procesar, pendientes,
        desde, hasta: ultimo,
        mensaje: pendientes ? `Procesados ${procesar} días; quedan ${pendientes}` : "Datos al día de hoy",
      };
    } finally {
      estado.lock = false;
      estado.lock_adquirido_en = undefined;
    }
  });
}

/** Procesa días desde `ultima_fecha_procesada + 1` hasta `hasta` (como máximo `maxDias`) sobre la
 *  base ya cargada y actualiza `ultima_fecha_procesada`. Lo usan `ponerAlDia` y el generador
 *  (auditoría A4: antes de agregar una corrida, la cartera previa se pone al día). */
export function avanzarHasta(db: Database, hasta: string, maxDias = Number.POSITIVE_INFINITY): { procesados: number; pendientes: number; desde: string; ultimo: string } {
  const estado = estadoDelSistema(db);
  const desde = sumarDias(estado.ultima_fecha_procesada, 1);
  const total = Math.max(0, diasEntre(desde, hasta) + (desde <= hasta ? 1 : 0));
  const procesar = Math.min(total, maxDias);
  for (let k = 0; k < procesar; k++) procesarDia(db, sumarDias(desde, k));
  const ultimo = procesar > 0 ? sumarDias(desde, procesar - 1) : estado.ultima_fecha_procesada;
  estado.ultima_fecha_procesada = ultimo;
  return { procesados: procesar, pendientes: Math.max(0, total - procesar), desde, ultimo };
}

function procesarDia(db: Database, fecha: string): void {
  const prng = crearPrng(semillaDesde(`puesta-al-dia-${fecha}`));
  const parametros = obtenerParametros();
  const dia = Number(fecha.slice(8, 10));
  const esIngreso = dia === 5;
  const esEgreso = dia === 20;
  // Auditoría A4: búsquedas con mapas (antes cada cuota recorría todos los préstamos y billeteras).
  const billeteraDe = new Map(db.billeteras.map((b) => [b.cliente_id, b]));
  const prestamoDe = new Map(db.prestamos.map((p) => [p.id, p]));
  const codigoDe = new Map(db.clientes.map((c) => [c.id, c.codigo]));

  if (esIngreso || esEgreso) {
    const descripcion = esIngreso ? DESCRIPCION_INGRESO : DESCRIPCION_EGRESO;
    // La generación de corridas ya creó estos eventos hasta su fecha: no duplicar.
    const yaRegistrados = new Set(db.movimientos
      .filter((m) => m.fecha === fecha && m.descripcion === descripcion).map((m) => m.billetera_id));
    const reserva = Number(parametros.simulacion.reserva_billetera_meses_ingreso ?? 0.5);
    for (const cliente of db.clientes) {
      if (cliente.fecha_registro > fecha) continue;
      const billetera = billeteraDe.get(cliente.id);
      if (!billetera || yaRegistrados.has(billetera.id)) continue;
      const montoBase = esIngreso ? cliente.ingreso_mensual_soles : cliente.egreso_mensual_soles;
      if (!(montoBase > 0)) continue;
      const monto = Math.round(montoBase * (0.94 + prng() * 0.12));
      const mov: Movimiento = {
        id: id(), billetera_id: billetera.id, fecha, tipo: esIngreso ? "ingreso" : "egreso",
        monto, medio: "automático",
        saldo_resultante: redondear(billetera.saldo + (esIngreso ? monto : -monto)),
        descripcion, created_at: new Date().toISOString(),
      };
      if (esEgreso && mov.saldo_resultante < 0) continue;
      billetera.saldo = Math.max(0, mov.saldo_resultante);
      billetera.actualizado_al = new Date().toISOString();
      db.movimientos.push(mov);
      // S-26 (H-39): solo para clientes generados; la billetera de un usuario registrado es suya.
      if (esEgreso && cliente.origen === "generado") {
        const reinversion = movimientoReinversion(billetera.id, fecha, billetera.saldo, cliente.ingreso_mensual_soles, reserva);
        if (reinversion) {
          billetera.saldo = reinversion.saldo_resultante;
          db.movimientos.push(reinversion);
        }
      }
    }
  }

  for (const cuota of db.cuotas) {
    if (cuota.estado === "pagada" || cuota.estado === "pagada_tarde") continue;
    // Nunca pagar ni marcar vencida una cuota antes de su fecha de vencimiento.
    if (fecha < cuota.fecha_vencimiento) continue;
    const prestamo = prestamoDe.get(cuota.prestamo_id);
    if (!prestamo || prestamo.fecha_desembolso > fecha) continue;
    // Auditoría A4: una cuota "pendiente" con el vencimiento ya pasado (por ejemplo, si la
    // cartera estuvo días sin ponerse al día) también se cobra; antes quedaba pendiente para siempre.
    const vencidaHoy = cuota.estado === "pendiente";
    const yaVencida = cuota.estado === "vencida";
    if (!vencidaHoy && !yaVencida) continue;
    const conRecordatorio = Boolean(cuota.recordatorio_enviado_en);
    const atrasoFrecuencia = Number(
      parametros.simulacion.atraso_corto_por_frecuencia?.[prestamo.frecuencia] ??
      parametros.simulacion.probabilidad_atraso_corto ?? 0.02,
    );
    // Un préstamo "moroso" paga como un buen pagador hasta su cuota de falla (la misma del generador).
    const codigo = codigoDe.get(prestamo.cliente_id) ?? prestamo.cliente_id;
    const falla = prestamo.destino_latente === "moroso" && cuota.numero >= cuotaDeFalla(clavePrestamo(codigo, prestamo), prestamo.n_cuotas);
    const baseProb = falla ? 0.02 : 1 - atrasoFrecuencia;
    const probabilidad = Math.min(0.99, baseProb + (conRecordatorio ? Number(parametros.simulacion.efecto_recordatorio ?? 0.15) : 0));
    if (prng() >= probabilidad) {
      cuota.estado = "vencida";
      cuota.dias_atraso = Math.max(0, diasEntre(cuota.fecha_vencimiento, fecha));
      continue;
    }
    const billetera = db.billeteras.find((b) => b.cliente_id === prestamo.cliente_id);
    if (!billetera || billetera.saldo < cuota.monto) {
      cuota.estado = "vencida";
      cuota.dias_atraso = Math.max(0, diasEntre(cuota.fecha_vencimiento, fecha));
      continue;
    }
    const atraso = Math.max(0, diasEntre(cuota.fecha_vencimiento, fecha));
    billetera.saldo = redondear(billetera.saldo - cuota.monto);
    billetera.actualizado_al = new Date().toISOString();
    cuota.estado = atraso > 0 ? "pagada_tarde" : "pagada";
    cuota.fecha_pago = fecha;
    cuota.monto_pagado = cuota.monto;
    cuota.dias_atraso = atraso;
    db.movimientos.push({
      id: id(), billetera_id: billetera.id, fecha, tipo: "pago_cuota", monto: cuota.monto,
      medio: "automático", saldo_resultante: billetera.saldo, cuota_id: cuota.id,
      descripcion: `Cuota ${cuota.numero}`, created_at: new Date().toISOString(),
    });
  }

  const cuotasPorPrestamo = new Map<string, Cuota[]>();
  for (const c of db.cuotas) {
    const lista = cuotasPorPrestamo.get(c.prestamo_id);
    if (lista) lista.push(c); else cuotasPorPrestamo.set(c.prestamo_id, [c]);
  }
  for (const prestamo of db.prestamos) {
    if (prestamo.fecha_desembolso > fecha) continue;
    prestamo.estado = estadoPrestamo(cuotasPorPrestamo.get(prestamo.id) ?? [], fecha);
  }

  renovarPrestamos(db, fecha, cuotasPorPrestamo, billeteraDe);

  const kpi = calcularKpiDiario(db, fecha);
  const previo = db.kpi_diario.find((k) => k.fecha === fecha);
  if (previo) Object.assign(previo, kpi);
  else db.kpi_diario.push(kpi);
}

/** S-27 (decisión del dueño, auditoría A4): renovación de créditos durante la puesta al día.
 *  Cuando un cliente generado termina de pagar su último préstamo, con la probabilidad de S-22
 *  (75 %) pide otro igual entre 5 y 30 días después. Sin esto la cartera solo se achicaba (los
 *  buenos pagadores terminaban y los morosos se quedaban hasta el castigo) y la mora simulada
 *  subía de ~5 % a 15–21 % en 90 días. Es determinista (sorteo por cliente y préstamo) e
 *  idempotente (solo renueva si el cliente no tiene un préstamo más nuevo). */
function renovarPrestamos(db: Database, fecha: string, cuotasPorPrestamo: Map<string, Cuota[]>,
  billeteraDe: Map<string, Database["billeteras"][number]>): void {
  const parametros = obtenerParametros();
  const proporcion = Number(parametros.simulacion.proporcion_clientes_activos ?? 0.75);
  const reservaMeses = Number(parametros.simulacion.reserva_prestamo_meses ?? 1);
  const ultimo = new Map<string, Prestamo>();
  for (const p of db.prestamos) {
    const actual = ultimo.get(p.cliente_id);
    if (!actual || p.fecha_desembolso >= actual.fecha_desembolso) ultimo.set(p.cliente_id, p);
  }
  const clientes = new Map(db.clientes.map((c) => [c.id, c]));
  const dias = new Map(parametros.frecuencias.map((f) => [f.codigo, f.dias_entre_cuotas]));
  for (const [clienteId, previo] of ultimo) {
    if (previo.estado !== "cancelado") continue;
    const cliente = clientes.get(clienteId);
    if (!cliente || cliente.origen !== "generado") continue;
    const cuotas = cuotasPorPrestamo.get(previo.id) ?? [];
    const fin = cuotas.reduce((m, c) => (c.fecha_pago && c.fecha_pago > m ? c.fecha_pago : m), previo.fecha_desembolso);
    const dado = crearPrng(semillaDesde(`renovacion-${cliente.codigo}-${previo.fecha_desembolso}-${previo.monto}`));
    if (dado() >= proporcion) continue;
    if (sumarDias(fin, 5 + Math.floor(dado() * 26)) !== fecha) continue;
    const producto = parametros.productos.find((p) => p.id === previo.producto_id || p.codigo === previo.producto_id);
    const billetera = billeteraDe.get(clienteId);
    if (!producto || !billetera) continue;

    // Mismo producto, frecuencia, plazo y monto que el préstamo que terminó (renovación simple).
    const previos = db.prestamos.filter((p) => p.cliente_id === clienteId).length;
    cliente.n_creditos_banco = categoriaCreditosBanco(previos);
    const montoDm = montoUCIDesdeSoles(previo.monto, producto);
    const perfil = perfilDesdeCliente(cliente, previo.plazo_meses, montoDm);
    const prediccion = predecir(perfil);
    const top = factoresTop(perfil);
    const probCalibrada = calibrar(prediccion.prob_riesgo_bruta, parametros.calibration.pi_origen, parametros.calibration.pi_objetivo);
    const destino: "pagador" | "moroso" = dado() < probCalibrada ? "moroso" : "pagador";
    const segmento = segmentar(previo.plazo_meses, montoDm, cliente.edad);
    const solicitud: Solicitud = {
      id: id(), cliente_id: clienteId, producto_id: previo.producto_id, monto: previo.monto,
      plazo_meses: previo.plazo_meses, frecuencia: previo.frecuencia, n_cuotas: previo.n_cuotas,
      cuota_estimada: redondear(calcularCuota(previo.monto, previo.tea, previo.frecuencia, previo.n_cuotas)),
      tea: previo.tea, prob_riesgo_bruta: prediccion.prob_riesgo_bruta, prob_calibrada: probCalibrada,
      banda: prediccion.banda, segmento, factores: [...top.suben, ...top.bajan], estado: "aprobada",
      motivo: "Renovación simulada (S-27)",
      created_at: `${sumarDias(fecha, -(1 + Math.floor(dado() * 3)))}T15:00:00.000Z`, decidida_en: `${fecha}T15:00:00.000Z`,
    };
    db.solicitudes.push(solicitud);
    const prestamo: Prestamo = {
      id: id(), cliente_id: clienteId, solicitud_id: solicitud.id, producto_id: previo.producto_id,
      monto: previo.monto, tea: previo.tea, plazo_meses: previo.plazo_meses, frecuencia: previo.frecuencia,
      n_cuotas: previo.n_cuotas, fecha_desembolso: fecha, estado: "vigente", banda: prediccion.banda,
      segmento, destino_latente: destino, created_at: new Date().toISOString(),
    };
    db.prestamos.push(prestamo);
    const plan = cronograma({ monto: previo.monto, tea: previo.tea, frecuencia: previo.frecuencia, n_cuotas: previo.n_cuotas, fecha_desembolso: fecha });
    const nuevas: Cuota[] = plan.map((c) => ({
      id: id(), prestamo_id: prestamo.id, numero: c.numero, fecha_vencimiento: c.fecha_vencimiento,
      capital: c.capital, interes: c.interes, monto: c.monto, estado: "pendiente", monto_pagado: 0,
      dias_atraso: 0, created_at: new Date().toISOString(),
    }));
    db.cuotas.push(...nuevas);
    cuotasPorPrestamo.set(prestamo.id, nuevas);
    // Desembolso a la billetera y uso del préstamo el mismo día, como en el generador (S-26).
    billetera.saldo = redondear(billetera.saldo + previo.monto);
    db.movimientos.push({
      id: id(), billetera_id: billetera.id, fecha, tipo: "desembolso", monto: previo.monto, medio: "automático",
      saldo_resultante: billetera.saldo, descripcion: `Desembolso ${producto.codigo} (renovación)`, created_at: new Date().toISOString(),
    });
    const reserva = Math.min(previo.monto, redondear(plan[0].monto * (30 / (dias.get(previo.frecuencia) ?? 30)) * reservaMeses));
    if (previo.monto - reserva > 0) {
      billetera.saldo = redondear(billetera.saldo - (previo.monto - reserva));
      db.movimientos.push({
        id: id(), billetera_id: billetera.id, fecha, tipo: "egreso", monto: redondear(previo.monto - reserva), medio: "automático",
        saldo_resultante: billetera.saldo, descripcion: DESCRIPCION_USO, created_at: new Date().toISOString(),
      });
    }
    billetera.actualizado_al = new Date().toISOString();
  }
}
