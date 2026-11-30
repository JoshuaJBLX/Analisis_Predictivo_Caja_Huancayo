import fs from "node:fs";
import path from "node:path";
import { hoyLima, obtenerParametros, sumarDias } from "@/lib/config";
import { estadoDelSistema, id, mutarBase } from "@/lib/db/store";
import { cronograma, redondear } from "@/lib/generador/amortizacion";
import { crearPrng, entero, mezclar, ponderado, seleccionar, type Prng } from "@/lib/generador/prng";
import { recalcularKpisHistorico, VERSION_KPI } from "@/lib/generador/kpis";
import { artefactoLogistica } from "@/lib/ml/artifacts";
import { calcularCuota, calibrar, predecir, segmentar } from "@/lib/ml/predict";
import type {
  Billetera, Cliente, Corrida, Cuota, Movimiento, Prestamo, Producto, Solicitud,
} from "@/lib/types";

const NOMBRES = [
  "Carlos", "María", "Jorge", "Rosa", "Luis", "Ana", "Miguel", "Lucía", "Javier", "Fernanda",
  "Diego", "Carmen", "Andrés", "Patricia", "Richard", "Gabriela", "Walter", "Silvia", "Pablo", "Roxana",
];
const APELLIDOS = [
  "Quispe", "Huamán", "Cahuana", "Rojas", "Vargas", "Ccama", "Palomino", "Gutiérrez", "Chávez", "Ortega",
  "Tapia", "Rivera", "Condori", "Salazar", "Aguilar", "Mendoza", "Paredes", "Navarro", "Espinoza", "Bendezú",
];
const SECTORES = ["Comercio", "Servicios", "Producción", "Transporte", "Agricultura"];

interface FilaUCI {
  id_credito: number;
  monto_dm: number;
  plazo_meses: number;
  edad: number;
  mal_pagador: number;
  [clave: string]: string | number;
}

function cargarPerfiles(): FilaUCI[] {
  const ruta = path.join(process.cwd(), "ml", "artifacts", "perfiles_uci.json");
  try {
    return JSON.parse(fs.readFileSync(ruta, "utf8")) as FilaUCI[];
  } catch {
    throw new Error("Faltan ml/artifacts/perfiles_uci.json. Ejecuta npm run ml:export antes de generar.");
  }
}

function diasEntre(desde: string, hasta: string): number {
  return Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / 86400000);
}

function montoDesdeUCI(montoUCI: number, montosOrdenados: number[], producto: Producto): number {
  let bajo = 0;
  let alto = montosOrdenados.length - 1;
  while (bajo < alto) {
    const medio = (bajo + alto) >> 1;
    if (montosOrdenados[medio] < montoUCI) bajo = medio + 1;
    else alto = medio;
  }
  const percentil = bajo / (montosOrdenados.length - 1);
  const soles = producto.monto_min_soles + percentil * (producto.monto_max_soles - producto.monto_min_soles);
  return Math.round(soles / 100) * 100;
}

export interface OpcionesCorrida {
  n_clientes: number;
  semilla?: number;
  pi_objetivo?: number;
  admin_id: string;
}

/** Genera una corrida nueva. SOLO AGREGA filas: nunca borra ni modifica cartera previa. */
export async function generarCorrida(opciones: OpcionesCorrida): Promise<Corrida> {
  const inicio = Date.now();
  const parametros = obtenerParametros();
  const semilla = opciones.semilla ?? Number(parametros.simulacion.semilla ?? 40129);
  const piObjetivo = opciones.pi_objetivo ?? parametros.calibration.pi_objetivo;
  const perfiles = cargarPerfiles().sort((a, b) => a.id_credito - b.id_credito);
  const montosUCI = perfiles.map((p) => p.monto_dm).sort((a, b) => a - b);
  const hoy = hoyLima();
  const inicioCartera = parametros.fecha_inicio;
  const diasTotales = Math.max(60, diasEntre(inicioCartera, hoy));
  const categoricas = artefactoLogistica().features_categoricas;
  const productos = parametros.productos.filter((p) => p.activo !== false);
  const frecuencias = new Map(parametros.frecuencias.map((f) => [f.codigo, f]));
  const conteos = { clientes: 0, prestamos: 0, cuotas: 0, movimientos: 0, solicitudes: 0 };

  return mutarBase((db) => {
    const corridaId = id();
    const prngGlobal = crearPrng(semilla);
    const orden = mezclar(prngGlobal, perfiles.map((_, i) => i)).slice(0, opciones.n_clientes);
    const todosLosMovimientos: { mov: Movimiento; fecha: string }[] = [];

    for (let idx = 0; idx < orden.length; idx++) {
      const fila = perfiles[orden[idx]];
      const dado: Prng = crearPrng((semilla + idx * 7919) >>> 0);
      const clienteId = id();
      const producto = ponderado(dado, productos.map((p) => ({ valor: p, peso: p.mezcla_pct })));
      const frecuencia = seleccionar(dado, producto.frecuencias_permitidas);
      const infoFreq = frecuencias.get(frecuencia);
      const diasCuota = infoFreq?.dias_entre_cuotas ?? 30;
      // S-10: tope de plazo por frecuencia (Diaria ≤ 3 meses, Semanal ≤ 12 meses).
      const topeFrecuencia = Math.max(1, infoFreq?.plazo_max_meses ?? 120);
      const registroOffset = entero(dado, 0, Math.max(0, diasTotales - 120));
      const fechaRegistro = sumarDias(inicioCartera, registroOffset);
      const diasParaPrestamos = Math.max(30, diasEntre(fechaRegistro, hoy) - 10);
      const plazoMax = Math.min(producto.plazo_max_meses, topeFrecuencia, Math.max(1, Math.floor(diasParaPrestamos / 30)));
      const plazo = Math.min(
        plazoMax,
        Math.max(producto.plazo_min_meses, Math.round(producto.plazo_min_meses + dado() * (plazoMax - producto.plazo_min_meses))),
      );
      const nCuotas = Math.max(1, Math.min(120, Math.floor((plazo * 30) / diasCuota)));
      const monto = montoDesdeUCI(fila.monto_dm, montosUCI, producto);
      // S-14 (docs/SUPUESTOS.md): punto medio del rango real de TEA del tarifario V18.
      const tea = redondear((producto.tea_min + producto.tea_max) / 2, 4);
      const cuotaEstimada = redondear(calcularCuota(monto, tea, frecuencia, nCuotas));
      const edad = Math.max(18, Math.round(fila.edad + (entero(dado, -2, 2))));
      const nHistorico = fila.n_creditos_banco === "1" ? 1 : fila.n_creditos_banco === "2 a 3" ? 2 : 3;
      const ingresoMin = Number(parametros.simulacion.ingreso_min_soles ?? 1500);
      const ingresoMax = Math.max(ingresoMin, Number(parametros.simulacion.ingreso_max_soles ?? 12000));
      const piso = Math.max(ingresoMin, Math.round((cuotaEstimada * 1.3) / 50) * 50);
      const ingresoMensual = Math.round(piso + dado() * Math.max(0, ingresoMax - piso));
      const ratioMin = Number(parametros.simulacion.egreso_ratio_min ?? 0.35);
      const ratioMax = Math.max(ratioMin, Number(parametros.simulacion.egreso_ratio_max ?? 0.65));
      const egresoMensual = Math.round(ingresoMensual * (ratioMin + dado() * (ratioMax - ratioMin)));
      const perfilML = Object.fromEntries(categoricas.map((c) => [c, String(fila[c])])) as Record<string, string>;
      const prediccion = predecir({
        ...perfilML,
        plazo_meses: plazo, monto_dm: fila.monto_dm, edad,
      } as Parameters<typeof predecir>[0]);
      const probCalibrada = calibrar(
        prediccion.prob_riesgo_bruta,
        parametros.calibration.pi_origen,
        piObjetivo,
      );
      const destino: "pagador" | "moroso" = dado() < probCalibrada ? "moroso" : "pagador";
      const segmento = segmentar(plazo, fila.monto_dm, edad);
      const tieneRetrasos = String(fila.historial_crediticio) === "Retrasos en el pasado";

      const cliente = {
        id: clienteId,
        codigo: `CLI-${String(db.clientes.length + 1).padStart(6, "0")}`,
        nombres: seleccionar(dado, NOMBRES), apellidos: seleccionar(dado, APELLIDOS),
        dni_mask: `****${String(entero(dado, 1000, 9999))}`,
        fecha_nacimiento: `${new Date().getUTCFullYear() - edad}-${String(entero(dado, 1, 12)).padStart(2, "0")}-15`,
        edad, region: String(parametros.simulacion.region_por_defecto ?? "Junín"), fecha_registro: fechaRegistro,
        origen: "generado", corrida_id: corridaId, perfil_uci_ref: fila.id_credito,
        sector: seleccionar(dado, SECTORES),
        ...perfilML,
        ingreso_mensual_soles: ingresoMensual, egreso_mensual_soles: egresoMensual,
        segmento, created_at: new Date().toISOString(),
      } as Cliente;
      db.clientes.push(cliente);
      conteos.clientes++;

      const billetera: Billetera = {
        id: id(), cliente_id: clienteId, saldo: 0, moneda: "PEN",
        actualizado_al: new Date().toISOString(), created_at: new Date().toISOString(),
      };
      db.billeteras.push(billetera);

      // Ingresos, egresos y recarga inicial antes de cualquier préstamo.
      const diaIngreso = 5;
      const diaEgreso = 20;
      let cursor = new Date(`${fechaRegistro}T00:00:00Z`);
      while (cursor <= new Date(`${hoy}T00:00:00Z`)) {
        const anio = cursor.getUTCFullYear();
        const mes = cursor.getUTCMonth();
        const ingresoFecha = new Date(Date.UTC(anio, mes, diaIngreso)).toISOString().slice(0, 10);
        const egresoFecha = new Date(Date.UTC(anio, mes, diaEgreso)).toISOString().slice(0, 10);
        if (ingresoFecha >= fechaRegistro && ingresoFecha <= hoy) {
          todosLosMovimientos.push({ fecha: ingresoFecha, mov: {
            id: id(), billetera_id: billetera.id, fecha: ingresoFecha, tipo: "ingreso",
            monto: Math.round(ingresoMensual * (0.94 + dado() * 0.12)),
            medio: "automático", saldo_resultante: 0, descripcion: "Ingreso mensual simulado",
            created_at: new Date().toISOString(),
          } });
        }
        if (egresoFecha >= fechaRegistro && egresoFecha <= hoy) {
          todosLosMovimientos.push({ fecha: egresoFecha, mov: {
            id: id(), billetera_id: billetera.id, fecha: egresoFecha, tipo: "egreso",
            monto: Math.round(egresoMensual * (0.92 + dado() * 0.16)),
            medio: "automático", saldo_resultante: 0, descripcion: "Egreso mensual simulado",
            created_at: new Date().toISOString(),
          } });
        }
        cursor = new Date(Date.UTC(anio, mes + 1, 1));
      }
      todosLosMovimientos.push({ fecha: fechaRegistro, mov: {
        id: id(), billetera_id: billetera.id, fecha: fechaRegistro, tipo: "recarga",
        monto: Math.round(Number(parametros.simulacion.recarga_media_soles ?? 250)), medio: "cajero simulado",
        saldo_resultante: 0, descripcion: "Recarga inicial simulada", created_at: new Date().toISOString(),
      } });

      for (let j = 0; j < nHistorico; j++) {
        const esUltimo = j === nHistorico - 1;
        const offset = registroOffset + Math.floor((j * diasParaPrestamos) / nHistorico);
        const fechaDesembolso = sumarDias(inicioCartera, Math.min(offset, Math.max(0, diasTotales - nCuotas * diasCuota - 5)));
        const plazoPrestamo = esUltimo ? plazo : Math.max(2, Math.min(plazo, 8));
        const cuotasPrevistas = esUltimo
          ? nCuotas
          : Math.max(1, Math.min(24, Math.floor((plazoPrestamo * 30) / diasCuota)));
        const montoPrestamo = esUltimo ? monto : Math.round((monto * (0.35 + dado() * 0.3)) / 100) * 100;
        const plan = cronograma({
          monto: montoPrestamo, tea, frecuencia, n_cuotas: cuotasPrevistas, fecha_desembolso: fechaDesembolso,
        });
        const solicitud: Solicitud = {
          id: id(), cliente_id: clienteId, producto_id: producto.id,
          monto: montoPrestamo, plazo_meses: plazoPrestamo, frecuencia,
          n_cuotas: cuotasPrevistas, cuota_estimada: redondear(calcularCuota(montoPrestamo, tea, frecuencia, cuotasPrevistas)),
          tea, prob_riesgo_bruta: prediccion.prob_riesgo_bruta, prob_calibrada: probCalibrada,
          banda: prediccion.banda, segmento, factores: [], estado: "aprobada",
          motivo: "Generada por corrida simulada", created_at: new Date().toISOString(),
          decidida_en: new Date().toISOString(),
        };
        db.solicitudes.push(solicitud);
        conteos.solicitudes++;
        const fallaDesde = esUltimo ? entero(dado, 2, Math.max(2, cuotasPrevistas)) : -1;
        const prestamo: Prestamo = {
          id: id(), cliente_id: clienteId, solicitud_id: solicitud.id, producto_id: producto.id,
          monto: montoPrestamo, tea, plazo_meses: plazoPrestamo, frecuencia, n_cuotas: cuotasPrevistas,
          fecha_desembolso: fechaDesembolso, estado: "vigente", banda: prediccion.banda,
          segmento, destino_latente: esUltimo ? destino : (tieneRetrasos && j === 0 ? "moroso" : "pagador"),
          created_at: new Date().toISOString(),
        };
        db.prestamos.push(prestamo);
        conteos.prestamos++;
        todosLosMovimientos.push({ fecha: fechaDesembolso, mov: {
          id: id(), billetera_id: billetera.id, fecha: fechaDesembolso, tipo: "desembolso",
          monto: montoPrestamo, medio: "automático",
          saldo_resultante: 0, descripcion: `Desembolso ${producto.codigo}`, created_at: new Date().toISOString(),
        } });

        for (const p of plan) {
          const cuota: Cuota = {
            id: id(), prestamo_id: prestamo.id, numero: p.numero,
            fecha_vencimiento: p.fecha_vencimiento, capital: p.capital, interes: p.interes,
            monto: p.monto, estado: "pendiente", monto_pagado: 0, dias_atraso: 0,
            created_at: new Date().toISOString(),
          };
          db.cuotas.push(cuota);
          conteos.cuotas++;
          const fallara = !esUltimo
            ? tieneRetrasos && j === 0 && p.numero === 2
            : prestamo.destino_latente === "moroso" && p.numero >= fallaDesde;
          if (p.fecha_vencimiento <= hoy) {
            todosLosMovimientos.push({
              fecha: p.fecha_vencimiento,
              mov: {
                id: id(), billetera_id: billetera.id, fecha: p.fecha_vencimiento, tipo: "pago_cuota",
                monto: p.monto, medio: "automático", saldo_resultante: 0, cuota_id: cuota.id,
                descripcion: `Cuota ${p.numero}`, created_at: new Date().toISOString(),
              },
            });
            if (fallara) {
              cuota.estado = "vencida";
              cuota.dias_atraso = Math.max(1, diasEntre(p.fecha_vencimiento, hoy));
              // El movimiento de pago se descarta más abajo al detectar la cuota vencida.
              todosLosMovimientos[todosLosMovimientos.length - 1].mov.id = `omitido-${cuota.id}`;
            }
          }
        }
      }
    }

    // Procesamos todos los eventos en orden cronológico para que el saldo siempre cuadre.
    const prioridad: Record<string, number> = {
      ingreso: 0, recarga: 1, desembolso: 2, egreso: 3, pago_cuota: 4,
    };
    const eventos = todosLosMovimientos.filter((e) => !e.mov.id.startsWith("omitido-"))
      .sort((a, b) => a.fecha.localeCompare(b.fecha) ||
        (prioridad[a.mov.tipo] ?? 9) - (prioridad[b.mov.tipo] ?? 9));
    const saldos = new Map<string, number>();
    const saldoDe = (billeteraId: string) => saldos.get(billeteraId) ?? 0;
    for (const e of eventos) {
      const esSalida = e.mov.tipo === "egreso" || e.mov.tipo === "pago_cuota";
      const delta = esSalida ? -e.mov.monto : e.mov.monto;
      const saldoActual = saldoDe(e.mov.billetera_id);
      // Un gasto simulado sin fondos no se ejecuta: nunca se registra un saldo negativo.
      if (esSalida && e.mov.tipo !== "pago_cuota" && saldoActual + delta < -0.005) continue;
      if (e.mov.tipo === "pago_cuota") {
        const cuota = db.cuotas.find((c) => c.id === e.mov.cuota_id);
        if (cuota && saldoActual + delta < 0) {
          cuota.estado = "vencida";
          cuota.dias_atraso = Math.max(1, diasEntre(cuota.fecha_vencimiento, hoy));
          continue;
        }
        if (cuota) {
          const atraso = diasEntre(cuota.fecha_vencimiento, e.fecha);
          cuota.estado = atraso > 0 ? "pagada_tarde" : "pagada";
          cuota.fecha_pago = e.fecha;
          cuota.monto_pagado = cuota.monto;
          cuota.dias_atraso = Math.max(0, atraso);
        }
      }
      const nuevo = redondear(saldoActual + delta);
      saldos.set(e.mov.billetera_id, nuevo);
      e.mov.saldo_resultante = nuevo;
      db.movimientos.push(e.mov);
      conteos.movimientos++;
    }
    for (const b of db.billeteras.filter((x) => db.clientes.some((c) => c.id === x.cliente_id && c.corrida_id === corridaId))) {
      b.saldo = Math.max(0, saldoDe(b.id));
      b.actualizado_al = new Date().toISOString();
    }

    for (const p of db.prestamos.filter((x) => db.clientes.some((c) => c.id === x.cliente_id && c.corrida_id === corridaId))) {
      const cuotas = db.cuotas.filter((c) => c.prestamo_id === p.id);
      if (cuotas.some((c) => c.estado === "vencida")) p.estado = "en_mora";
      else if (cuotas.length > 0 && cuotas.every((c) => c.estado === "pagada" || c.estado === "pagada_tarde")) p.estado = "cancelado";
      else p.estado = "vigente";
    }

    // Vincula el primer cliente de la corrida con la cuenta demo «cliente@demo.local»
    // para que su portal funcione justo después de generar (modo local y Supabase).
    const primero = db.clientes.find((c) => c.corrida_id === corridaId);
    const demoLocal = db.usuarios_locales.find((u) => u.email === "cliente@demo.local");
    const perfilDemo = db.perfiles.find((p) => p.email === "cliente@demo.local")
      ?? (demoLocal ? db.perfiles.find((p) => p.user_id === demoLocal.id) : undefined);
    if (primero && perfilDemo && !perfilDemo.cliente_id) {
      perfilDemo.cliente_id = primero.id;
      if (demoLocal && !demoLocal.cliente_id) demoLocal.cliente_id = primero.id;
    }

    // La corrida ya dejó la cartera al día: evitar que ponerAlDia replayee los
    // movimientos mensuales de los últimos meses y los duplique.
    const estado = estadoDelSistema(db);
    estado.ultima_fecha_procesada = hoy;
    estado.lock = false;
    estado.lock_adquirido_en = undefined;

    recalcularKpisHistorico(db, inicioCartera, hoy);
    estado.version_kpi = VERSION_KPI;

    const corrida: Corrida = {
      id: corridaId, admin_id: opciones.admin_id, n_clientes: opciones.n_clientes,
      semilla, pi_objetivo: piObjetivo, fecha: hoy, duracion_ms: Date.now() - inicio,
      conteos, estado: "completada", created_at: new Date().toISOString(),
    };
    db.corridas_generador.push(corrida);
    db.bitacora.push({
      id: id(), usuario_id: opciones.admin_id, accion: "generar_corrida", entidad: corridaId,
      detalle: `${opciones.n_clientes} clientes · semilla ${semilla} · ${conteos.cuotas} cuotas`,
      fecha: new Date().toISOString(), created_at: new Date().toISOString(),
    });
    return corrida;
  });
}

/** Estimación previa de filas para avisar si se acerca al límite de 500 MB. */
export function estimarFilas(nClientes: number) {
  const porCliente = { clientes: 1, billeteras: 1, movimientos: 26, solicitudes: 2, prestamos: 2, cuotas: 30 };
  const total = Object.values(porCliente).reduce((s, v) => s + v, 0) * nClientes;
  return {
    filas: total,
    mbAproximados: Math.round((total * 450) / 1024 / 1024 * 100) / 100,
    detalle: porCliente,
    aviso: total * 450 > 450 * 1024 * 1024 ? "Se acerca al límite de 500 MB" : null,
  };
}
