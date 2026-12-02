/** Auditoría A12 (H-96): la app guarda y muestra la probabilidad de NO pago (igual que el ML).
 *  Si un proveedor devuelve un número que contradice su propio veredicto (por ejemplo «paga»
 *  con 0,97, que es la probabilidad de pagar), se invierte para que quede de no pago.
 *  Se aplica al guardar una opinión nueva y al leer las ya guardadas. */
export function probabilidadNoPago(veredicto: string, probabilidad: number): number;
export function probabilidadNoPago(veredicto: string, probabilidad: number | null): number | null;
export function probabilidadNoPago(veredicto: string, probabilidad: number | null): number | null {
  if (probabilidad === null || (veredicto !== "paga" && veredicto !== "no_paga")) return probabilidad;
  const contradice = (veredicto === "paga" && probabilidad > 0.5) || (veredicto === "no_paga" && probabilidad < 0.5);
  return contradice ? Math.round((1 - probabilidad) * 1000) / 1000 : probabilidad;
}
