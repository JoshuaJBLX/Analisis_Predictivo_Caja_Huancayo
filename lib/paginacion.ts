/** Auditoría A9 (H-76, H-77): paginación y filtros en el servidor para las tablas grandes.
 *  Los filtros viven en la URL (?q=…&banda=…&pagina=2), así el navegador recibe solo la
 *  página visible y no toda la cartera. Todo lo que llega de la URL se valida aquí. */

export type ParametrosUrl = Record<string, string | string[] | undefined>;

export interface Pagina<T> {
  filas: T[];
  /** Página actual (1, 2, …), ya ajustada al rango válido. */
  pagina: number;
  paginas: number;
  /** Filas que cumplen los filtros (antes de cortar la página). */
  filtradas: number;
}

function primero(parametros: ParametrosUrl, clave: string): string {
  const valor = parametros[clave];
  return (Array.isArray(valor) ? valor[0] : valor) ?? "";
}

/** Texto libre de búsqueda: recortado y con tope de largo. */
export function textoUrl(parametros: ParametrosUrl, clave: string, maximo = 60): string {
  return primero(parametros, clave).trim().slice(0, maximo);
}

/** Entero positivo; cualquier otra cosa vuelve a 1. */
export function paginaUrl(parametros: ParametrosUrl, clave = "pagina"): number {
  const n = Number.parseInt(primero(parametros, clave), 10);
  return Number.isFinite(n) && n >= 1 ? Math.min(n, 100_000) : 1;
}

/** Una opción de una lista cerrada; si no es válida, la opción por defecto. */
export function opcionUrl<T extends string>(parametros: ParametrosUrl, clave: string, validas: readonly T[], defecto: T): T {
  const valor = primero(parametros, clave) as T;
  return validas.includes(valor) ? valor : defecto;
}

/** Minúsculas y sin tildes, para que «chavez» encuentre «Chávez». */
export function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

export function paginar<T>(filas: T[], pagina: number, tamano: number): Pagina<T> {
  const paginas = Math.max(1, Math.ceil(filas.length / tamano));
  const actual = Math.min(Math.max(1, pagina), paginas);
  return {
    filas: filas.slice((actual - 1) * tamano, actual * tamano),
    pagina: actual,
    paginas,
    filtradas: filas.length,
  };
}
