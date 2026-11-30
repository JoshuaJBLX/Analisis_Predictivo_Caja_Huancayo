import { sumarDias } from "@/lib/config";
import { calcularCuota, tasaPeriodo } from "@/lib/ml/predict";

export interface CuotaCalculada {
  numero: number;
  fecha_vencimiento: string;
  capital: number;
  interes: number;
  monto: number;
  saldo_final: number;
}

/** Amortización francesa. La tasa del período se deriva de la TEA según la frecuencia. */
export function cronograma(params: {
  monto: number; tea: number; frecuencia: string; n_cuotas: number; fecha_desembolso: string;
}): CuotaCalculada[] {
  const i = tasaPeriodo(params.tea, params.frecuencia);
  const dias: Record<string, number> = { Mensual: 30, Quincenal: 15, Semanal: 7, Diaria: 1 };
  const paso = dias[params.frecuencia] ?? 30;
  const cuota = redondear(calcularCuota(params.monto, params.tea, params.frecuencia, params.n_cuotas));
  // Auditoría A4: se trabaja en céntimos para que la suma de los capitales sea EXACTAMENTE el
  // monto (antes cada capital se redondeaba por separado y la suma podía diferir en S/ 0,01–0,02).
  let saldo = redondear(params.monto);
  const resultado: CuotaCalculada[] = [];
  for (let n = 1; n <= params.n_cuotas; n++) {
    const interes = redondear(saldo * i);
    const ultima = n === params.n_cuotas;
    const capital = ultima ? saldo : Math.min(saldo, redondear(cuota - interes));
    saldo = redondear(saldo - capital);
    resultado.push({
      numero: n,
      fecha_vencimiento: sumarDias(params.fecha_desembolso, paso * n),
      capital,
      interes,
      monto: redondear(capital + interes),
      saldo_final: saldo,
    });
  }
  return resultado;
}

export function redondear(valor: number, decimales = 2): number {
  const f = 10 ** decimales;
  return Math.round((valor + Number.EPSILON) * f) / f;
}
