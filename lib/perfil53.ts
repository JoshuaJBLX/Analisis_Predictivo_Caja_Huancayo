/** Formulario del cliente registrado (plan maestro, sección 5.3; auditoría A2, H-34).
 *  Cada pregunta está en lenguaje peruano y cada respuesta corresponde EXACTAMENTE a una
 *  categoría del DICCIONARIO del C2 (ml/artifacts/logistica.json). Dos atributos NO se
 *  preguntan porque se calculan: cuota_sobre_ingreso (cuota estimada / ingreso) y
 *  n_creditos_banco (préstamos del cliente en el sistema). Archivo seguro para cliente y servidor. */

export interface Opcion53 { etiqueta: string; categoria: string }
export interface Pregunta53 { feature: string; pregunta: string; ayuda?: string; opciones: Opcion53[] }

export const PREGUNTAS_53: Pregunta53[] = [
  {
    feature: "estado_cuenta", pregunta: "¿Cómo está tu cuenta de ahorros o corriente?",
    opciones: [
      { etiqueta: "No tengo cuenta en ningún banco ni caja", categoria: "Sin cuenta corriente" },
      { etiqueta: "Mi cuenta está en negativo o sobregirada", categoria: "Saldo negativo (< 0 DM)" },
      { etiqueta: "Tengo poco saldo en mi cuenta", categoria: "Saldo 0 a 200 DM" },
      { etiqueta: "Tengo buen saldo o me depositan el sueldo en la cuenta", categoria: "Saldo ≥ 200 DM o sueldo" },
    ],
  },
  {
    feature: "historial_crediticio", pregunta: "¿Cómo ha sido tu historial de créditos?",
    opciones: [
      { etiqueta: "Nunca tuve créditos o ya los pagué todos", categoria: "Sin créditos o todos pagados" },
      { etiqueta: "Tengo créditos y los pago al día", categoria: "Créditos vigentes al día" },
      { etiqueta: "Pagué todos mis créditos con esta Caja", categoria: "Todos los créditos de este banco pagados" },
      { etiqueta: "Tengo deudas en otras entidades", categoria: "Cuenta crítica / créditos en otras entidades" },
      { etiqueta: "Tuve retrasos en mis pagos", categoria: "Retrasos en el pasado" },
    ],
  },
  {
    feature: "proposito", pregunta: "¿Para qué usarás el préstamo?",
    ayuda: "«Capital de trabajo o negocio» se registra como «Poco frecuentes» porque así se agrupó «Negocio» en el C2 (limitación documentada en SUPUESTOS.md).",
    opciones: [
      { etiqueta: "Capital de trabajo o negocio", categoria: "Poco frecuentes" },
      { etiqueta: "Comprar un vehículo nuevo", categoria: "Auto nuevo" },
      { etiqueta: "Comprar un vehículo usado", categoria: "Auto usado" },
      { etiqueta: "Muebles, equipos o electrodomésticos", categoria: "Muebles / equipamiento" },
      { etiqueta: "Reparaciones o mejoras de la vivienda", categoria: "Reparaciones" },
      { etiqueta: "Estudios o capacitación", categoria: "Recapacitación" },
      { etiqueta: "Otro destino", categoria: "Otros" },
    ],
  },
  {
    feature: "ahorro", pregunta: "¿Cuánto tienes ahorrado?",
    opciones: [
      { etiqueta: "Nada", categoria: "Sin ahorro / desconocido" },
      { etiqueta: "Poco", categoria: "< 100 DM" },
      { etiqueta: "Algo", categoria: "100 a 500 DM" },
      { etiqueta: "Bastante", categoria: "500 a 1000 DM" },
      { etiqueta: "Mucho", categoria: "≥ 1000 DM" },
    ],
  },
  {
    feature: "antiguedad_empleo", pregunta: "¿Cuánto tiempo llevas en tu trabajo o negocio?",
    opciones: [
      { etiqueta: "No trabajo por ahora", categoria: "Desempleado" },
      { etiqueta: "Menos de 1 año", categoria: "< 1 año" },
      { etiqueta: "De 1 a 4 años", categoria: "1 a 4 años" },
      { etiqueta: "De 4 a 7 años", categoria: "4 a 7 años" },
      { etiqueta: "7 años o más", categoria: "≥ 7 años" },
    ],
  },
  {
    feature: "otros_deudores", pregunta: "¿Tendrás codeudor o garante?",
    opciones: [
      { etiqueta: "No", categoria: "Ninguno" },
      { etiqueta: "Sí, un codeudor", categoria: "Codeudor" },
      { etiqueta: "Sí, un garante", categoria: "Garante" },
    ],
  },
  {
    feature: "anios_residencia", pregunta: "¿Cuántos años vives en tu domicilio actual?",
    opciones: [
      { etiqueta: "Menos de 1 año", categoria: "< 1 año" },
      { etiqueta: "De 1 a 4 años", categoria: "1 a 4 años" },
      { etiqueta: "De 4 a 7 años", categoria: "4 a 7 años" },
      { etiqueta: "7 años o más", categoria: "≥ 7 años" },
    ],
  },
  {
    feature: "patrimonio", pregunta: "¿Qué bienes tienes?",
    opciones: [
      { etiqueta: "Ninguno", categoria: "Sin bienes / desconocido" },
      { etiqueta: "Un vehículo u otro bien", categoria: "Auto u otro" },
      { etiqueta: "Ahorros a plazo o seguro de vida", categoria: "Ahorro o seguro de vida" },
      { etiqueta: "Casa o terreno", categoria: "Inmueble" },
    ],
  },
  {
    feature: "otros_planes_pago", pregunta: "¿Tienes otras deudas a plazos?",
    opciones: [
      { etiqueta: "No", categoria: "Ninguno" },
      { etiqueta: "Sí, con bancos o cajas", categoria: "Con bancos" },
      { etiqueta: "Sí, con tiendas", categoria: "Con tiendas" },
    ],
  },
  {
    feature: "vivienda", pregunta: "Tu vivienda es…",
    opciones: [
      { etiqueta: "Familiar o prestada (no pago)", categoria: "Gratuita" },
      { etiqueta: "Alquilada", categoria: "Alquilada" },
      { etiqueta: "Propia", categoria: "Propia" },
    ],
  },
  {
    feature: "tipo_empleo", pregunta: "¿Qué tipo de trabajo tienes?",
    opciones: [
      { etiqueta: "Trabajo eventual o sin calificación", categoria: "No calificado" },
      { etiqueta: "Empleado/a con oficio o calificación", categoria: "Empleado calificado" },
      { etiqueta: "Gerente, independiente o profesional", categoria: "Gerente / independiente / alta calificación" },
    ],
  },
  {
    feature: "dependientes", pregunta: "¿Cuántas personas dependen económicamente de ti?",
    opciones: [
      { etiqueta: "De 0 a 2", categoria: "0 a 2" },
      { etiqueta: "3 o más", categoria: "3 o más" },
    ],
  },
  {
    feature: "telefono", pregunta: "¿Tienes un teléfono registrado a tu nombre?",
    opciones: [
      { etiqueta: "Sí", categoria: "Sí" },
      { etiqueta: "No", categoria: "No" },
    ],
  },
];

export const FEATURES_PREGUNTADAS = PREGUNTAS_53.map((p) => p.feature);

/** Plan 5.3: cuota_sobre_ingreso se CALCULA (cuota mensual estimada / ingreso mensual). */
export function categoriaCuotaIngreso(cuotaMensual: number, ingresoMensual: number): string {
  const r = ingresoMensual > 0 ? cuotaMensual / ingresoMensual : 1;
  if (r >= 0.35) return "≥ 35 %";
  if (r >= 0.25) return "25 a 35 %";
  if (r >= 0.20) return "20 a 25 %";
  return "< 20 %";
}

/** Plan 5.3: n_creditos_banco se CALCULA con los préstamos del cliente en el sistema
 *  (incluye el que está solicitando, como en UCI: créditos existentes en este banco). */
export function categoriaCreditosBanco(prestamosPrevios: number): string {
  const n = prestamosPrevios + 1;
  if (n >= 4) return "4 o más";
  if (n >= 2) return "2 a 3";
  return "1";
}

/** Cuotas por mes según la frecuencia (para llevar la cuota a su equivalente mensual). */
export function cuotasPorMes(frecuencia: string): number {
  return frecuencia === "Diaria" ? 30 : frecuencia === "Semanal" ? 30 / 7 : frecuencia === "Quincenal" ? 2 : 1;
}

/** Un cliente registrado completa su perfil 5.3 al declarar su ingreso mensual. */
export function perfilCompleto(cliente: { ingreso_mensual_soles: number }): boolean {
  return cliente.ingreso_mensual_soles > 0;
}
