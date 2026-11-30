/** Utilidades puras de presentación. Seguras para servidor y cliente. */

export function dinero(valor: number, decimales = 2): string {
  return new Intl.NumberFormat("es-PE", {
    style: "currency",
    currency: "PEN",
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  }).format(Number.isFinite(valor) ? valor : 0);
}

export function numero(valor: number, decimales = 0): string {
  return new Intl.NumberFormat("es-PE", {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  }).format(Number.isFinite(valor) ? valor : 0);
}

/** Recibe una fracción (0,044) o un porcentaje ya expresado (4,44) según `yaEnPorcentaje`. */
export function porcentaje(valor: number, decimales = 1, yaEnPorcentaje = false): string {
  const n = yaEnPorcentaje ? valor : valor * 100;
  return `${numero(n, decimales)} %`;
}

const ZONA = "America/Lima";

/** Partes de fecha/hora en America/Lima de una marca de tiempo ISO (auditoría A2, H-31):
 *  `iso.slice(0, 10)` daba el día en UTC, que después de las 7 p. m. en Lima ya es "mañana". */
function partesLima(instante: string): Record<string, string> {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(instante));
  return Object.fromEntries(partes.map((p) => [p.type, p.value]));
}

const SOLO_FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** Fecha corta dd/mm/aaaa. Una fecha civil (AAAA-MM-DD) se muestra tal cual; una marca de
 *  tiempo se convierte al día de Lima. */
export function fechaCorta(fecha?: string): string {
  if (!fecha) return "—";
  if (SOLO_FECHA.test(fecha)) {
    const [anio, mes, dia] = fecha.split("-");
    return `${dia}/${mes}/${anio}`;
  }
  if (Number.isNaN(Date.parse(fecha))) return fecha.slice(0, 10);
  const p = partesLima(fecha);
  return `${p.day}/${p.month}/${p.year}`;
}

export function fechaHora(fecha?: string): string {
  if (!fecha) return "—";
  if (SOLO_FECHA.test(fecha) || Number.isNaN(Date.parse(fecha))) return fechaCorta(fecha);
  const p = partesLima(fecha);
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`;
}

export function mensajeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  return "Ocurrió un error inesperado. Intenta nuevamente.";
}

/** Lee JSON de una respuesta; si falla el parseo, usa el texto como mensaje. */
export async function leerRespuesta<T>(respuesta: Response): Promise<T> {
  const texto = await respuesta.text();
  let datos: unknown = {};
  try {
    datos = texto ? JSON.parse(texto) : {};
  } catch {
    throw new Error(texto.slice(0, 200) || "Respuesta inválida del servidor");
  }
  if (!respuesta.ok) {
    const error = (datos as { error?: unknown })?.error;
    throw new Error(
      typeof error === "string" && error ? error : `Error ${respuesta.status}: no se pudo completar la solicitud`,
    );
  }
  return datos as T;
}

export function iniciales(nombre: string): string {
  return nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}
