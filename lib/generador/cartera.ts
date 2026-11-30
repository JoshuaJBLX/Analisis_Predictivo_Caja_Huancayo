import fs from "node:fs";
import path from "node:path";
import { hoyLima, obtenerParametros, sumarDias } from "@/lib/config";
import { estadoDelSistema, id, mutarBase } from "@/lib/db/store";
import { cronograma, redondear } from "@/lib/generador/amortizacion";
import { clavePrestamo, crearPrng, cuotaDeFalla, entero, mezclar, ponderado, seleccionar, type Prng } from "@/lib/generador/prng";
import { estadoPrestamo, recalcularKpisHistorico, VERSION_KPI } from "@/lib/generador/kpis";
import { DESCRIPCION_EGRESO, DESCRIPCION_USO, movimientoReinversion } from "@/lib/generador/billetera";
import { avanzarHasta } from "@/lib/generador/ponerAlDia";
import { artefactoLogistica } from "@/lib/ml/artifacts";
import { calcularCuota, calibrar, factoresTop, predecir, segmentar, type PerfilML } from "@/lib/ml/predict";
import { montoSolesDesdeUCI, montoUCIDesdeSoles } from "@/lib/ml/montos";
import { categoriaCreditosBanco, categoriaCuotaIngreso } from "@/lib/perfil53";
import type {
  Billetera, Cliente, Corrida, Cuota, Movimiento, Prestamo, Solicitud,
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
/** Mínimo de créditos simulados que exige cada categoría UCI de n_creditos_banco. El plan 5.2.7
 *  limita a 1–3 préstamos desde 2025: con "4 o más", el resto es anterior a 2025 (no se simula). */
const MIN_CREDITOS: Record<string, number> = { "1": 1, "2 a 3": 2, "4 o más": 3 };

/** S-23: rango de "cuota mensual / ingreso mensual" para cada categoría UCI de
 *  cuota_sobre_ingreso. El ingreso simulado se deriva de la cuota con este rango, así el
 *  perfil queda coherente con su categoría (plan 5.2, punto 2; auditoría A1/H-28). */
const RATIO_CUOTA_INGRESO: Record<string, [number, number]> = {
  "< 20 %": [0.10, 0.20],
  "20 a 25 %": [0.20, 0.25],
  "25 a 35 %": [0.25, 0.35],
  "≥ 35 %": [0.35, 0.45],
};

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

function maxFecha(a: string, b: string): string {
  return a > b ? a : b;
}

export interface OpcionesCorrida {
  n_clientes: number;
  semilla?: number;
  pi_objetivo?: number;
  admin_id: string;
}

interface PlanPrestamo { n: number; plazo: number; monto: number; esActual: boolean }

/** Genera una corrida nueva. SOLO AGREGA filas: nunca borra ni modifica cartera previa.
 *
 *  Línea de tiempo de cada cliente (auditoría A1/H-28):
 *  · su último préstamo sigue EN CURSO hoy con probabilidad S-22 (renovación); si no, ya terminó;
 *  · los préstamos anteriores (según n_creditos_banco de UCI) van antes, uno tras otro;
 *  · el plazo del préstamo actual es el del crédito UCI remuestreado, acotado al producto
 *    y a la frecuencia (S-10);
 *  · el ingreso sale de la cuota mensual y de la categoría UCI cuota_sobre_ingreso (S-23),
 *    con margen para los egresos: un buen pagador puede pagar sus cuotas. */
export async function generarCorrida(opciones: OpcionesCorrida): Promise<Corrida> {
  const inicio = Date.now();
  const parametros = obtenerParametros();
  const semilla = opciones.semilla ?? Number(parametros.simulacion.semilla ?? 40129);
  const piObjetivo = opciones.pi_objetivo ?? parametros.calibration.pi_objetivo;
  const proporcionActivos = Number(parametros.simulacion.proporcion_clientes_activos ?? 0.75);
  const perfiles = cargarPerfiles().sort((a, b) => a.id_credito - b.id_credito);
  const hoy = hoyLima();
  const inicioCartera = parametros.fecha_inicio;
  const diasTotales = Math.max(60, diasEntre(inicioCartera, hoy));
  const categoricas = artefactoLogistica().features_categoricas;
  const productos = parametros.productos.filter((p) => p.activo !== false);
  const frecuencias = new Map(parametros.frecuencias.map((f) => [f.codigo, f]));
  const conteos = { clientes: 0, prestamos: 0, cuotas: 0, movimientos: 0, solicitudes: 0 };
  const reservaPrestamo = Number(parametros.simulacion.reserva_prestamo_meses ?? 1);
  const reservaBilletera = Number(parametros.simulacion.reserva_billetera_meses_ingreso ?? 0.5);

  return mutarBase((db) => {
    // Auditoría A4: si la cartera previa no estaba al día, primero se procesa hasta hoy. Antes la
    // corrida marcaba "al día" sin procesar esos días y sus cuotas quedaban pendientes para siempre.
    if (db.clientes.length > 0 && estadoDelSistema(db).ultima_fecha_procesada < hoy) avanzarHasta(db, hoy);
    const corridaId = id();
    const prngGlobal = crearPrng(semilla);
    const orden = mezclar(prngGlobal, perfiles.map((_, i) => i)).slice(0, opciones.n_clientes);
    const todosLosMovimientos: { mov: Movimiento; fecha: string }[] = [];
    const prestamosCorrida: Prestamo[] = [];

    for (let idx = 0; idx < orden.length; idx++) {
      const fila = perfiles[orden[idx]];
      const dado: Prng = crearPrng((semilla + idx * 7919) >>> 0);
      const clienteId = id();
      const producto = ponderado(dado, productos.map((p) => ({ valor: p, peso: p.mezcla_pct })));
      // S-10 + auditoría A4: solo frecuencias cuyo tope de plazo alcanza el plazo mínimo del
      // producto (antes salían hipotecarios diarios de 4 meses, con mínimo de 12).
      const compatibles = producto.frecuencias_permitidas.filter(
        (f) => (frecuencias.get(f)?.plazo_max_meses ?? 120) >= producto.plazo_min_meses);
      const frecuencia = seleccionar(dado, compatibles.length ? compatibles : producto.frecuencias_permitidas);
      const infoFreq = frecuencias.get(frecuencia);
      const diasCuota = infoFreq?.dias_entre_cuotas ?? 30;
      const cuotasPorMes = 30 / diasCuota;
      // S-10: tope de plazo por frecuencia (Diaria ≤ 3 meses, Semanal ≤ 12 meses).
      const topeFrecuencia = Math.max(1, infoFreq?.plazo_max_meses ?? 120);
      const plazoTope = Math.max(producto.plazo_min_meses, Math.min(producto.plazo_max_meses, topeFrecuencia));
      /** N.º de cuotas para un plazo en meses, sin bajar del plazo mínimo del producto. */
      const cuotasPara = (plazoMeses: number) => {
        let n = Math.max(1, Math.min(120, Math.floor((plazoMeses * 30) / diasCuota)));
        if (Math.round((n * diasCuota) / 30) < producto.plazo_min_meses) {
          n = Math.min(120, Math.ceil((producto.plazo_min_meses * 30) / diasCuota));
        }
        return { n, plazo: Math.max(1, Math.round((n * diasCuota) / 30)) };
      };
      const plazoObjetivo = Math.min(plazoTope, Math.max(producto.plazo_min_meses, Math.round(fila.plazo_meses)));
      const { n: nCuotas, plazo } = cuotasPara(plazoObjetivo);
      let monto = montoSolesDesdeUCI(fila.monto_dm, producto); // S-13: lognormal anclada al ticket real
      // S-14 (docs/SUPUESTOS.md): punto medio del rango real de TEA del tarifario V18.
      const tea = redondear((producto.tea_min + producto.tea_max) / 2, 4);
      let cuotaEstimada = redondear(calcularCuota(monto, tea, frecuencia, nCuotas));
      const edad = Math.max(18, Math.round(fila.edad + (entero(dado, -2, 2))));
      // UCI: créditos existentes en este banco, incluido el actual, con el tope de 3 del plan 5.2.7.
      // Plan 5.2.7: "Retrasos en el pasado" exige al menos un préstamo ANTERIOR (con atrasos).
      const tieneRetrasos = String(fila.historial_crediticio) === "Retrasos en el pasado";
      const nUCI = fila.n_creditos_banco === "1" ? 1 : fila.n_creditos_banco === "2 a 3" ? entero(dado, 2, 3) : 3;
      const nHistorico = tieneRetrasos ? Math.max(2, nUCI) : nUCI;

      // Préstamos anteriores (ya cancelados): más chicos y cortos que el actual, dentro de los
      // límites del producto (auditoría A4: antes un hipotecario previo podía durar 2 meses).
      let anteriores: PlanPrestamo[] = Array.from({ length: nHistorico - 1 }, () => {
        const previo = cuotasPara(Math.max(producto.plazo_min_meses, Math.min(plazo, 8)));
        const montoPrev = Math.max(producto.monto_min_soles, Math.round((monto * (0.35 + dado() * 0.3)) / 100) * 100);
        return { n: previo.n, plazo: previo.plazo, monto: montoPrev, esActual: false };
      });

      // Línea de tiempo: el préstamo actual primero (S-22), los anteriores hacia atrás.
      const duracionActual = nCuotas * diasCuota;
      const enCurso = dado() < proporcionActivos || duracionActual + 5 >= diasTotales;
      const desembolsoActual = enCurso
        ? maxFecha(inicioCartera, sumarDias(hoy, -Math.max(1, Math.round(duracionActual * (0.05 + 0.9 * dado())))))
        : sumarDias(inicioCartera, entero(dado, 0, Math.max(0, diasTotales - duracionActual - 5)));
      const desembolsos: string[] = [desembolsoActual];
      let finAnterior = sumarDias(desembolsoActual, -entero(dado, 5, 30));
      for (let j = anteriores.length - 1; j >= 0; j--) {
        const inicioPrevio = sumarDias(finAnterior, -anteriores[j].n * diasCuota);
        if (inicioPrevio < inicioCartera) { anteriores = anteriores.slice(j + 1); break; }
        desembolsos.unshift(inicioPrevio);
        finAnterior = sumarDias(inicioPrevio, -entero(dado, 5, 30));
      }
      let planes: PlanPrestamo[] = [...anteriores, { n: nCuotas, plazo, monto, esActual: true }];
      const fechaRegistro = maxFecha(inicioCartera, sumarDias(desembolsos[0], -entero(dado, 0, 45)));

      // S-23: ingreso coherente con la cuota mensual y la categoría UCI de cuota/ingreso.
      const cuotaMensualDe = () => Math.max(
        cuotaEstimada * cuotasPorMes,
        ...anteriores.map((a) => calcularCuota(a.monto, tea, frecuencia, a.n) * cuotasPorMes),
      );
      let cuotaMensualMax = cuotaMensualDe();
      const [ratioBajo, ratioAlto] = RATIO_CUOTA_INGRESO[String(fila.cuota_sobre_ingreso)] ?? [0.15, 0.30];
      const ratioSorteado = ratioBajo + dado() * (ratioAlto - ratioBajo);
      const ingresoMin = Number(parametros.simulacion.ingreso_min_soles ?? 1500);
      const ingresoMax = Number(parametros.simulacion.ingreso_max_soles ?? 12000);
      // Capacidad de pago (auditoría A4): si el ingreso necesario pasa el máximo de S-12, el
      // préstamo se reduce como lo haría la Caja al evaluar; nunca baja del mínimo del producto.
      if (cuotaMensualMax / ratioSorteado > ingresoMax) {
        const factor = (ingresoMax * ratioSorteado) / cuotaMensualMax;
        const ajustar = (m: number) => Math.max(producto.monto_min_soles, Math.floor((m * factor) / 100) * 100);
        monto = ajustar(monto);
        anteriores = anteriores.map((ant) => ({ ...ant, monto: Math.min(ant.monto, ajustar(ant.monto)) }));
        cuotaEstimada = redondear(calcularCuota(monto, tea, frecuencia, nCuotas));
        cuotaMensualMax = cuotaMensualDe();
        planes = [...anteriores, { n: nCuotas, plazo, monto, esActual: true }];
      }
      const ingresoMensual = Math.min(ingresoMax, Math.max(ingresoMin, Math.round(cuotaMensualMax / ratioSorteado / 10) * 10));
      const ratioCuota = cuotaMensualMax / ingresoMensual;
      const ratioMin = Number(parametros.simulacion.egreso_ratio_min ?? 0.35);
      const ratioMax = Math.max(ratioMin, Number(parametros.simulacion.egreso_ratio_max ?? 0.65));
      // Cuota + egresos ≤ 90 % del ingreso: queda margen para ahorrar y pagar a tiempo.
      const egresoAlto = Math.min(ratioMax, 0.9 - ratioCuota);
      const egresoBajo = Math.min(ratioMin, egresoAlto);
      const egresoMensual = Math.round(ingresoMensual * (egresoBajo + dado() * (egresoAlto - egresoBajo)));

      // Perfil coherente con lo generado (plan 5.3; auditoría A4): n_creditos_banco y
      // cuota_sobre_ingreso se calculan igual que para un cliente registrado. Casi siempre
      // coinciden con la categoría UCI; cambian solo si la línea de tiempo no alcanzó para
      // todos los préstamos previos o si el ingreso mínimo (S-23) bajó la proporción.
      const perfilML = Object.fromEntries(categoricas.map((c) => [c, String(fila[c])])) as Record<string, string>;
      if (planes.length < (MIN_CREDITOS[perfilML.n_creditos_banco] ?? 1) || (perfilML.n_creditos_banco === "1" && planes.length > 1)) {
        perfilML.n_creditos_banco = categoriaCreditosBanco(planes.length - 1);
      }
      perfilML.cuota_sobre_ingreso = categoriaCuotaIngreso(cuotaMensualMax, ingresoMensual);
      // El modelo y K-Means reciben el monto UCI equivalente al monto REAL en soles (como en una
      // solicitud de la app): coincide con el UCI original salvo que la capacidad de pago lo redujo.
      const montoDm = montoUCIDesdeSoles(monto, producto);
      const perfilCompletoML = { ...perfilML, plazo_meses: plazo, monto_dm: montoDm, edad } as unknown as PerfilML;
      const prediccion = predecir(perfilCompletoML);
      const top = factoresTop(perfilCompletoML);
      const factores = [...top.suben, ...top.bajan];
      const probCalibrada = calibrar(
        prediccion.prob_riesgo_bruta,
        parametros.calibration.pi_origen,
        piObjetivo,
      );
      const destino: "pagador" | "moroso" = dado() < probCalibrada ? "moroso" : "pagador";
      const segmento = segmentar(plazo, montoDm, edad);
      // Fecha de nacimiento coherente con la edad a hoy (antes siempre era el día 15 de un mes
      // al azar, y en 1 de cada 12 casos la edad no cuadraba).
      const cumple = `${Number(hoy.slice(0, 4)) - edad}-${hoy.slice(5) === "02-29" ? "02-28" : hoy.slice(5)}`;
      const fechaNacimiento = sumarDias(cumple, -entero(dado, 0, 364));

      const cliente = {
        id: clienteId,
        codigo: `CLI-${String(db.clientes.length + 1).padStart(6, "0")}`,
        nombres: seleccionar(dado, NOMBRES), apellidos: seleccionar(dado, APELLIDOS),
        dni_mask: `****${String(entero(dado, 1000, 9999))}`,
        fecha_nacimiento: fechaNacimiento,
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

      // Ingresos, egresos y recarga inicial desde el registro.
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
            medio: "automático", saldo_resultante: 0, descripcion: DESCRIPCION_EGRESO,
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

      planes.forEach((pl, j) => {
        const fechaDesembolso = desembolsos[j];
        const plan = cronograma({
          monto: pl.monto, tea, frecuencia, n_cuotas: pl.n, fecha_desembolso: fechaDesembolso,
        });
        // H-19: la solicitud se fecha unos días antes de su desembolso (10:00 en Lima).
        const fechaSolicitud = maxFecha(fechaRegistro, sumarDias(fechaDesembolso, -entero(dado, 1, 5)));
        const solicitud: Solicitud = {
          id: id(), cliente_id: clienteId, producto_id: producto.id,
          monto: pl.monto, plazo_meses: pl.plazo, frecuencia,
          n_cuotas: pl.n, cuota_estimada: redondear(calcularCuota(pl.monto, tea, frecuencia, pl.n)),
          tea, prob_riesgo_bruta: prediccion.prob_riesgo_bruta, prob_calibrada: probCalibrada,
          banda: prediccion.banda, segmento, factores, estado: "aprobada",
          motivo: "Generada por corrida simulada", created_at: `${fechaSolicitud}T15:00:00.000Z`,
          decidida_en: `${fechaDesembolso}T15:00:00.000Z`,
        };
        db.solicitudes.push(solicitud);
        conteos.solicitudes++;
        const destinoPrestamo: "pagador" | "moroso" = pl.esActual ? destino : "pagador";
        const fallaDesde = pl.esActual
          ? cuotaDeFalla(clavePrestamo(cliente.codigo, { fecha_desembolso: fechaDesembolso, monto: pl.monto }), pl.n)
          : Number.POSITIVE_INFINITY;
        // UCI "Retrasos en el pasado": el primer préstamo anterior tuvo una cuota pagada tarde
        // (plan 5.2.7). Si la línea de tiempo no dejó lugar para un préstamo anterior (empezó
        // cerca del 1-ene-2025), el atraso queda en la primera cuota del préstamo actual.
        const cuotaTarde = tieneRetrasos && j === 0 ? (pl.esActual ? 1 : Math.min(2, pl.n)) : -1;
        const diasTarde = cuotaTarde > 0 ? entero(dado, 10, 45) : 0;
        const prestamo: Prestamo = {
          id: id(), cliente_id: clienteId, solicitud_id: solicitud.id, producto_id: producto.id,
          monto: pl.monto, tea, plazo_meses: pl.plazo, frecuencia, n_cuotas: pl.n,
          fecha_desembolso: fechaDesembolso, estado: "vigente", banda: prediccion.banda,
          segmento, destino_latente: destinoPrestamo, created_at: new Date().toISOString(),
        };
        db.prestamos.push(prestamo);
        prestamosCorrida.push(prestamo);
        conteos.prestamos++;
        todosLosMovimientos.push({ fecha: fechaDesembolso, mov: {
          id: id(), billetera_id: billetera.id, fecha: fechaDesembolso, tipo: "desembolso",
          monto: pl.monto, medio: "automático",
          saldo_resultante: 0, descripcion: `Desembolso ${producto.codigo}`, created_at: new Date().toISOString(),
        } });
        // H-39 (S-26): el cliente usa el préstamo el mismo día (capital de trabajo, compra) y
        // guarda solo una reserva de ~1 mes de cuotas. Antes el desembolso entero quedaba en la
        // billetera y la cobertura billetera/cuota llegaba a cientos de veces.
        const reserva = Math.min(pl.monto, redondear(calcularCuota(pl.monto, tea, frecuencia, pl.n) * cuotasPorMes * reservaPrestamo));
        if (pl.monto - reserva > 0) {
          todosLosMovimientos.push({ fecha: fechaDesembolso, mov: {
            id: id(), billetera_id: billetera.id, fecha: fechaDesembolso, tipo: "egreso",
            monto: redondear(pl.monto - reserva), medio: "automático", saldo_resultante: 0,
            descripcion: DESCRIPCION_USO, created_at: new Date().toISOString(),
          } });
        }

        for (const p of plan) {
          const cuota: Cuota = {
            id: id(), prestamo_id: prestamo.id, numero: p.numero,
            fecha_vencimiento: p.fecha_vencimiento, capital: p.capital, interes: p.interes,
            monto: p.monto, estado: "pendiente", monto_pagado: 0, dias_atraso: 0,
            created_at: new Date().toISOString(),
          };
          db.cuotas.push(cuota);
          conteos.cuotas++;
          if (p.fecha_vencimiento > hoy) continue; // todavía no vence: queda pendiente
          const fechaPago = p.numero === cuotaTarde ? sumarDias(p.fecha_vencimiento, diasTarde) : p.fecha_vencimiento;
          const fallara = destinoPrestamo === "moroso" && p.numero >= fallaDesde;
          if (fallara || fechaPago > hoy) {
            cuota.estado = "vencida";
            cuota.dias_atraso = Math.max(1, diasEntre(p.fecha_vencimiento, hoy));
            continue;
          }
          todosLosMovimientos.push({
            fecha: fechaPago,
            mov: {
              id: id(), billetera_id: billetera.id, fecha: fechaPago, tipo: "pago_cuota",
              monto: p.monto, medio: "automático", saldo_resultante: 0, cuota_id: cuota.id,
              descripcion: `Cuota ${p.numero}`, created_at: new Date().toISOString(),
            },
          });
        }
      });
    }

    // Procesamos todos los eventos en orden cronológico para que el saldo siempre cuadre.
    const prioridad: Record<string, number> = {
      ingreso: 0, recarga: 1, desembolso: 2, egreso: 3, pago_cuota: 4,
    };
    // El uso del préstamo va justo después de su desembolso (antes que los egresos del mes).
    const ordenDe = (m: Movimiento) => (m.descripcion === DESCRIPCION_USO ? 2.5 : prioridad[m.tipo] ?? 9);
    const eventos = todosLosMovimientos
      .sort((a, b) => a.fecha.localeCompare(b.fecha) || ordenDe(a.mov) - ordenDe(b.mov));
    const cuotaPorId = new Map(db.cuotas.map((c) => [c.id, c]));
    const saldos = new Map<string, number>();
    const saldoDe = (billeteraId: string) => saldos.get(billeteraId) ?? 0;
    const ingresoPorBilletera = new Map(db.billeteras.map((b) => [b.id, db.clientes.find((c) => c.id === b.cliente_id)?.ingreso_mensual_soles ?? 0]));
    // Auditoría A4: una cuota que no se pudo cobrar por falta de saldo se cobra (tarde) con el
    // siguiente ingreso o recarga del cliente. Antes quedaba vencida para siempre y un buen
    // pagador terminaba en mora (1 caso en 6 semillas de 300 clientes).
    const porCobrar = new Map<string, { cuota: Cuota; mov: Movimiento }[]>();
    for (const e of eventos) {
      const esSalida = e.mov.tipo === "egreso" || e.mov.tipo === "pago_cuota";
      const delta = esSalida ? -e.mov.monto : e.mov.monto;
      const saldoActual = saldoDe(e.mov.billetera_id);
      // Un gasto simulado sin fondos no se ejecuta: nunca se registra un saldo negativo.
      if (esSalida && e.mov.tipo !== "pago_cuota" && saldoActual + delta < -0.005) continue;
      if (e.mov.tipo === "pago_cuota") {
        const cuota = e.mov.cuota_id ? cuotaPorId.get(e.mov.cuota_id) : undefined;
        if (cuota && saldoActual + delta < 0) {
          cuota.estado = "vencida";
          cuota.dias_atraso = Math.max(1, diasEntre(cuota.fecha_vencimiento, hoy));
          porCobrar.set(e.mov.billetera_id, [...(porCobrar.get(e.mov.billetera_id) ?? []), { cuota, mov: e.mov }]);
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
      const pendientes = porCobrar.get(e.mov.billetera_id);
      if ((e.mov.tipo === "ingreso" || e.mov.tipo === "recarga") && pendientes?.length) {
        while (pendientes.length && saldoDe(e.mov.billetera_id) >= pendientes[0].cuota.monto) {
          const { cuota, mov } = pendientes.shift()!;
          const saldo = redondear(saldoDe(e.mov.billetera_id) - cuota.monto);
          saldos.set(e.mov.billetera_id, saldo);
          cuota.estado = "pagada_tarde";
          cuota.fecha_pago = e.fecha;
          cuota.monto_pagado = cuota.monto;
          cuota.dias_atraso = Math.max(1, diasEntre(cuota.fecha_vencimiento, e.fecha));
          db.movimientos.push({ ...mov, fecha: e.fecha, saldo_resultante: saldo });
          conteos.movimientos++;
        }
      }
      // S-26 (H-39): el día del egreso mensual, el excedente sobre la reserva sale de la billetera.
      if (e.mov.descripcion === DESCRIPCION_EGRESO) {
        const reinversion = movimientoReinversion(e.mov.billetera_id, e.fecha, nuevo,
          ingresoPorBilletera.get(e.mov.billetera_id) ?? 0, reservaBilletera);
        if (reinversion) {
          saldos.set(e.mov.billetera_id, reinversion.saldo_resultante);
          db.movimientos.push(reinversion);
          conteos.movimientos++;
        }
      }
    }
    for (const b of db.billeteras.filter((x) => db.clientes.some((c) => c.id === x.cliente_id && c.corrida_id === corridaId))) {
      b.saldo = Math.max(0, saldoDe(b.id));
      b.actualizado_al = new Date().toISOString();
    }

    const cuotasPorPrestamo = new Map<string, Cuota[]>();
    for (const c of db.cuotas) {
      const lista = cuotasPorPrestamo.get(c.prestamo_id);
      if (lista) lista.push(c); else cuotasPorPrestamo.set(c.prestamo_id, [c]);
    }
    for (const p of prestamosCorrida) p.estado = estadoPrestamo(cuotasPorPrestamo.get(p.id) ?? [], hoy);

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

/** Estimación previa de filas para avisar si se acerca al límite de 500 MB.
 *  Promedios medidos en la auditoría A4 (300 clientes, semilla 40129; `tests/generador.test.ts`):
 *  88 movimientos (ahora incluye el uso del préstamo y la reinversión del excedente, S-26),
 *  67 cuotas y 1,4 préstamos por cliente. A1 había medido 64 y 62 (H-20). */
export function estimarFilas(nClientes: number, filasExistentes = 0) {
  const porCliente = { clientes: 1, billeteras: 1, movimientos: 88, solicitudes: 1.4, prestamos: 1.4, cuotas: 67 };
  const total = Math.round(Object.values(porCliente).reduce((s, v) => s + v, 0) * nClientes);
  const mb = (filas: number) => Math.round((filas * BYTES_POR_FILA) / 1024 / 1024 * 100) / 100;
  // Auditoría A4: el aviso considera la base COMPLETA después de generar (antes solo la corrida
  // nueva, que nunca llegaba al límite). Medido en Supabase: ~470 bytes por fila de cuotas y
  // movimientos con índices, más ~12 MB fijos del proyecto (sistema y Auth).
  const mbDespues = Math.round((mb(filasExistentes + total) + MB_FIJOS_SUPABASE) * 100) / 100;
  return {
    filas: total,
    mbAproximados: mb(total),
    mbBaseDespues: mbDespues,
    detalle: porCliente,
    aviso: mbDespues > LIMITE_MB * 0.9
      ? `La base quedaría en unos ${Math.round(mbDespues)} MB: se acerca al límite de ${LIMITE_MB} MB del plan gratuito`
      : null,
  };
}

const BYTES_POR_FILA = 470;
const MB_FIJOS_SUPABASE = 12;
const LIMITE_MB = 500;

/** Filas de negocio que ya hay en la base (para el aviso de tamaño). */
export function filasDeNegocio(db: { clientes: unknown[]; billeteras: unknown[]; movimientos: unknown[]; solicitudes: unknown[]; prestamos: unknown[]; cuotas: unknown[]; kpi_diario: unknown[] }): number {
  return db.clientes.length + db.billeteras.length + db.movimientos.length + db.solicitudes.length
    + db.prestamos.length + db.cuotas.length + db.kpi_diario.length;
}
