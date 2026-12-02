import { hoyLima, obtenerParametros, sumarDias } from "@/lib/config";
import { estadoDelSistema, id, leerBase, mutarBase } from "@/lib/db/store";
import { crearPrng, semillaDesde } from "@/lib/generador/prng";
import { calcularKpiDiario, estadoPrestamo, recalcularKpisHistorico, VERSION_KPI } from "@/lib/generador/kpis";
import { redondear } from "@/lib/generador/amortizacion";
import type { Cuota, Database, Movimiento } from "@/lib/types";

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

/** H-06 · Puesta al día automática "al entrar" (plan, sección 2 y Prompt 6).
 *  Se llama con `after()` desde los layouts de cada rol: corre DESPUÉS de enviar la
 *  página, así que no congela la pantalla. Si la cartera ya está al día no escribe
 *  nada; si faltan días, procesa lotes hasta terminar o hasta agotar el presupuesto
 *  de tiempo (la siguiente visita continúa donde quedó). */
export async function programarPuestaAlDia(presupuestoMs = 45_000): Promise<void> {
  try {
    const inicio = Date.now();
    const db = await leerBase();
    if (db.estado_sistema.length === 0 || db.clientes.length === 0) return;
    const estado = estadoDelSistema(db);
    if (estado.ultima_fecha_procesada >= hoyLima() && estado.version_kpi === VERSION_KPI) return;
    for (let lote = 0; lote < 10 && Date.now() - inicio < presupuestoMs; lote++) {
      const r = await ponerAlDia();
      if (!r.ok || r.pendientes === 0) return;
    }
  } catch (error) {
    // Nunca rompe la navegación: el admin puede reintentarlo con "Poner al día ahora".
    console.error("[puesta al día automática]", error);
  }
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
      const desde = sumarDias(estado.ultima_fecha_procesada, 1);
      const total = Math.max(0, diasEntre(desde, hoy) + (desde <= hoy ? 1 : 0));
      if (total === 0) {
        return {
          ok: true, procesados: 0, pendientes: 0,
          mensaje: recalculado ? "KPI recalculados; datos al día de hoy" : "Datos al día de hoy",
        };
      }
      const procesar = Math.min(total, maxDiasPorLote);
      for (let k = 0; k < procesar; k++) {
        procesarDia(db, sumarDias(desde, k));
      }
      const ultimo = sumarDias(desde, procesar - 1);
      estado.ultima_fecha_procesada = ultimo;
      const pendientes = Math.max(0, total - procesar);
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

function procesarDia(db: Database, fecha: string): void {
  const prng = crearPrng(semillaDesde(`puesta-al-dia-${fecha}`));
  const parametros = obtenerParametros();
  const dia = Number(fecha.slice(8, 10));
  const esIngreso = dia === 5;
  const esEgreso = dia === 20;

  if (esIngreso || esEgreso) {
    for (const cliente of db.clientes) {
      if (cliente.fecha_registro > fecha) continue;
      const billetera = db.billeteras.find((b) => b.cliente_id === cliente.id);
      if (!billetera) continue;
      // La generación de corridas ya creó estos eventos hasta hoy: no duplicar.
      if (db.movimientos.some((m) => m.billetera_id === billetera.id && m.fecha === fecha &&
          m.tipo === (esIngreso ? "ingreso" : "egreso"))) continue;
      const montoBase = esIngreso ? cliente.ingreso_mensual_soles : cliente.egreso_mensual_soles;
      const monto = Math.round(montoBase * (0.94 + prng() * 0.12));
      const mov: Movimiento = {
        id: id(), billetera_id: billetera.id, fecha, tipo: esIngreso ? "ingreso" : "egreso",
        monto, medio: "automático",
        saldo_resultante: redondear(billetera.saldo + (esIngreso ? monto : -monto)),
        descripcion: esIngreso ? "Ingreso mensual simulado" : "Egreso mensual simulado",
        created_at: new Date().toISOString(),
      };
      if (esEgreso && mov.saldo_resultante < 0) continue;
      billetera.saldo = Math.max(0, mov.saldo_resultante);
      billetera.actualizado_al = new Date().toISOString();
      db.movimientos.push(mov);
    }
  }

  for (const cuota of db.cuotas) {
    if (cuota.estado === "pagada" || cuota.estado === "pagada_tarde") continue;
    const prestamo = db.prestamos.find((p) => p.id === cuota.prestamo_id);
    if (!prestamo || prestamo.fecha_desembolso > fecha) continue;
    // Nunca pagar ni marcar vencida una cuota antes de su fecha de vencimiento.
    if (fecha < cuota.fecha_vencimiento) continue;
    const vencidaHoy = cuota.fecha_vencimiento === fecha && cuota.estado === "pendiente";
    const yaVencida = cuota.estado === "vencida";
    if (!vencidaHoy && !yaVencida) continue;
    const conRecordatorio = Boolean(cuota.recordatorio_enviado_en);
    const atrasoFrecuencia = Number(
      parametros.simulacion.atraso_corto_por_frecuencia?.[prestamo.frecuencia] ??
      parametros.simulacion.probabilidad_atraso_corto ?? 0.02,
    );
    const baseProb = prestamo.destino_latente === "pagador" ? 1 - atrasoFrecuencia : 0.02;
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

  const kpi = calcularKpiDiario(db, fecha);
  const previo = db.kpi_diario.find((k) => k.fecha === fecha);
  if (previo) Object.assign(previo, kpi);
  else db.kpi_diario.push(kpi);
}
