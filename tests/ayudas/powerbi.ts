/** Ayudas de prueba para la exportación a Power BI (auditoría A8). */
export type Fila = Record<string, string>;

/** Lector de CSV con comillas (RFC 4180), como el de Power Query. */
export function leerCsv(texto: string): Fila[] {
  const filas: string[][] = [];
  let campo = "", fila: string[] = [], comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (comillas) {
      if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++; } else if (c === '"') comillas = false; else campo += c;
    } else if (c === '"') comillas = true;
    else if (c === ",") { fila.push(campo); campo = ""; }
    else if (c === "\n") { fila.push(campo.replace(/\r$/, "")); filas.push(fila); fila = []; campo = ""; }
    else campo += c;
  }
  if (campo || fila.length) { fila.push(campo); filas.push(fila); }
  const [cab, ...resto] = filas;
  return resto.map((f) => Object.fromEntries(cab.map((c, i) => [c, f[i] ?? ""])));
}

/** Medidas DAX de docs/POWERBI.md §4, ejecutadas con la misma lógica sobre los CSV. */
export function medidasDax(t: Record<string, Fila[]>) {
  const num = (v: string) => Number(v);
  const corte = t.fact_kpi_diario.map((k) => k.fecha).sort().at(-1)!; // [Fecha de corte] = MAX(fact_kpi_diario[fecha])
  const kpi = t.fact_kpi_diario.filter((k) => k.fecha === corte);
  const suma = (col: string) => kpi.reduce((s, k) => s + num(k[col]), 0);
  const sumarDias = (f: string, n: number) => new Date(Date.parse(`${f}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  const enRiesgo = t.fact_cuotas.filter((c) => c.estado_cuota === "pendiente" && c.fecha >= corte && c.fecha <= sumarDias(corte, 7));
  const conRec = t.fact_cuotas.filter((c) => c.tuvo_recordatorio === "1");
  const pagadasTras = conRec.filter((c) => c.fecha_pago !== undefined && c.fecha_pago !== "" && c.fecha_pago >= c.fecha && c.fecha_pago <= sumarDias(c.fecha, 3));
  const conOpinion = t.fact_solicitudes.filter((s) => num(s.coincide_llm) >= 0);
  const pct = (a: number, b: number) => (b > 0 ? (a / b) * 100 : null);
  return {
    "Ratio de mora simulado": pct(suma("saldo_atrasado"), suma("saldo_vigente")),
    "Pagos a tiempo": pct(suma("cuotas_pagadas_tiempo"), suma("cuotas_exigibles")),
    "Aprobación ágil": pct(t.fact_solicitudes.filter((s) => s.banda === "Bajo").length, t.fact_solicitudes.length),
    "Cuotas en riesgo atendidas": pct(enRiesgo.filter((c) => c.tuvo_recordatorio === "1").length, enRiesgo.length),
    "Pago tras recordatorio": pct(pagadasTras.length, conRec.length),
    "Coincidencia ML vs IA generativa": pct(conOpinion.reduce((s, x) => s + num(x.coincide_llm), 0), conOpinion.length),
  } as Record<string, number | null>;
}

