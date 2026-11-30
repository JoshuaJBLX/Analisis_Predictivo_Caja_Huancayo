/** PRNG determinista (mulberry32 + hash de cadena). Prohibido Math.random en simulación. */
export function semillaDesde(texto: string): number {
  let h = 2166136261;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function crearPrng(semilla: number): () => number {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Prng = () => number;

export function entero(prng: Prng, min: number, max: number): number {
  return min + Math.floor(prng() * (max - min + 1));
}

export function seleccionar<T>(prng: Prng, lista: T[]): T {
  return lista[Math.floor(prng() * lista.length)];
}

/** Fisher-Yates: orden aleatorio sin el sesgo de sort(() => prng() - 0.5). */
export function mezclar<T>(prng: Prng, lista: readonly T[]): T[] {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(prng() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

export function Bernoulli(prng: Prng, p: number): boolean {
  return prng() < p;
}

/** Muestra por pesos acumulados (para mezcla de productos). */
export function ponderado<T>(prng: Prng, lista: { valor: T; peso: number }[]): T {
  const total = lista.reduce((s, x) => s + Math.max(0, x.peso), 0);
  let r = prng() * total;
  for (const item of lista) {
    r -= Math.max(0, item.peso);
    if (r <= 0) return item.valor;
  }
  return lista[lista.length - 1].valor;
}

/** Auditoría A4: cuota desde la que un préstamo "moroso" deja de pagar, entre la 2 y la última.
 *  Es determinista por préstamo para que el generador y la puesta al día usen la MISMA cuota
 *  (antes la puesta al día hacía fallar a todos los morosos desde la siguiente cuota). */
export function cuotaDeFalla(clave: string, nCuotas: number): number {
  const u = crearPrng(semillaDesde(`falla-${clave}`))();
  return 2 + Math.floor(u * Math.max(1, nCuotas - 1));
}

/** Clave estable de un préstamo para los sorteos que deben repetirse en cada proceso. */
export function clavePrestamo(codigoCliente: string, p: { fecha_desembolso: string; monto: number }): string {
  return `${codigoCliente}|${p.fecha_desembolso}|${p.monto}`;
}
