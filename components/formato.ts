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

export function fechaCorta(fecha?: string): string {
  if (!fecha) return "—";
  const parte = fecha.slice(0, 10);
  const [anio, mes, dia] = parte.split("-");
  if (!anio || !mes || !dia) return parte;
  return `${dia}/${mes}/${anio}`;
}

export function fechaHora(fecha?: string): string {
  if (!fecha) return "—";
  return `${fechaCorta(fecha)} ${fecha.slice(11, 16)}`.trim();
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
