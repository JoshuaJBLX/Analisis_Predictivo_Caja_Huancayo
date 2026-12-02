/** Auditoría A6 (plan A6.4 y A6.5) · Evaluación REAL del LLM. Gasta cupo: NO corre con `npm test`.
 *    $env:RS_EVALUAR_LLM = "1"; npx vitest run tests/auditoria/evaluar_llm.test.ts
 *  Opcional: $env:RS_N_CASOS = "60" (muestra estratificada de los 300 de prueba; 60 = 6 pedidos).
 *  Necesita OPENROUTER_API_KEY o GEMINI_API_KEY en .env.local (no se imprimen).
 *  1. Calidad: 10 casos (3 Bajo, 4 Medio, 3 Alto) → veredicto, probabilidad, confianza, 3 factores y
 *     explicación en español; «coincide con el ML» bien calculado. (10 pedidos)
 *  2. LLM vs logística en los MISMOS casos de prueba del C2, en lotes de 10.
 *  Guarda el resultado en ml/evaluacion/llm_vs_logistica.json para docs/MODELOS.md §8. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const activa = process.env.RS_EVALUAR_LLM === "1";
// A12: pausa entre pedidos para no chocar con el límite por minuto del plan gratuito de Gemini.
const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));
const PAUSA_MS = Number(process.env.RS_PAUSA_MS ?? 4500);

function cargarEnv(archivo: string): void {
  const ruta = path.join(process.cwd(), archivo);
  if (!fs.existsSync(ruta)) return;
  for (const linea of fs.readFileSync(ruta, "utf8").split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(linea.trim());
    if (m && m[2]) process.env[m[1]] = m[2];
  }
}

function filasPrueba(): Record<string, string>[] {
  const lineas = fs.readFileSync(path.join(process.cwd(), "ml", "golden", "golden_predicciones.csv"), "utf8").trim().split(/\r?\n/);
  const cab = lineas[0].split(",");
  return lineas.slice(1).map((l) => Object.fromEntries(l.split(",").map((v, i) => [cab[i], v]))).filter((f) => f.conjunto === "Prueba");
}

function describir(f: Record<string, string>): string {
  return `${f.edad} años; cuenta: ${f.estado_cuenta}; historial: ${f.historial_crediticio}; propósito: ${f.proposito}; ahorro: ${f.ahorro}; ` +
    `empleo: ${f.antiguedad_empleo} (${f.tipo_empleo}); cuota/ingreso: ${f.cuota_sobre_ingreso}; vivienda: ${f.vivienda}; ` +
    `créditos en el banco: ${f.n_creditos_banco}; plazo ${f.plazo_meses} meses; monto ${f.monto_dm} DM (escala UCI)`;
}

describe.skipIf(!activa)("evaluación real del LLM (gasta cupo)", () => {
  it("calidad de 10 casos y comparación con la logística", async () => {
    cargarEnv(".env.local");
    const { proveedoresDisponibles, consultarProveedor, extraerJSON } = await import("@/lib/llm/proveedores");
    const { opinionProveedor } = await import("@/lib/llm/servicio");
    const { probabilidadNoPago } = await import("@/lib/llm/probabilidad");
    const { compararConLogistica, evaluarLotes, muestraEstratificada } = await import("@/lib/llm/evaluacion");
    const { bandaDe } = await import("@/lib/ml/artifacts");
    const proveedores = proveedoresDisponibles();
    expect(proveedores.length, "Configura OPENROUTER_API_KEY o GEMINI_API_KEY en .env.local").toBeGreaterThan(0);
    const filas = filasPrueba();

    // 1. Calidad: 10 casos repartidos por banda (3 Bajo, 4 Medio, 3 Alto).
    const porBanda = (b: string, n: number) => filas.filter((f) => bandaDe(Number(f.prob)) === b).slice(0, n);
    const calidad = [...porBanda("Bajo", 3), ...porBanda("Medio", 4), ...porBanda("Alto", 3)];
    const ctx = { proveedores, agotados: [], registro: [] };
    const resultados: Record<string, unknown>[] = [];
    for (const f of calidad) {
      const banda = bandaDe(Number(f.prob));
      // A12: mismo respaldo que la app (OpenRouter → Gemini); antes solo se probaba el primero.
      let r: Awaited<ReturnType<typeof opinionProveedor>> | null = null;
      let usado = "";
      for (const p of proveedores) {
        try {
          r = await opinionProveedor(p, { entidadId: f.id_credito, entidadTipo: "cliente", resumen: describir(f), bandaML: banda, probML: Number(f.prob) }, ctx);
          usado = p;
          break;
        } catch { /* respaldo */ }
      }
      expect(r, `ningún proveedor respondió el caso ${f.id_credito}`).not.toBeNull();
      if (!r) continue;
      await pausa(PAUSA_MS);
      const coincide = (r.datos.veredicto === "no_paga") === (banda === "Alto" || banda === "Medio");
      resultados.push({ id: f.id_credito, banda, proveedor: usado, modelo: r.modelo, veredicto: r.datos.veredicto,
        prob_no_pago: probabilidadNoPago(r.datos.veredicto, r.datos.probabilidad), confianza: r.datos.confianza, coincide, explicacion: r.datos.explicacion });
      expect(r.datos.factores).toHaveLength(3);
      expect(r.datos.explicacion, "explicación en español").toMatch(/[áéíóúñ]|\b(el|la|de|que|por)\b/i);
    }

    // 2. LLM vs logística en lotes de 10 (respaldo OpenRouter → Gemini por lote).
    const casos = filas.map((f) => ({ id: Number(f.id_credito), descripcion: describir(f), mal_pagador: Number(f.mal_pagador) as 0 | 1, prob_logistica: Number(f.prob) }));
    const muestra = muestraEstratificada(casos, Number(process.env.RS_N_CASOS ?? 60));
    const { predicciones, lotesFallidos } = await evaluarLotes(muestra, async (mensajes) => {
      await pausa(PAUSA_MS);
      for (const p of proveedores) {
        try { return extraerJSON((await consultarProveedor(p, mensajes)).texto); } catch { /* respaldo */ }
      }
      throw new Error("ningún proveedor respondió");
    });
    const comparacion = compararConLogistica(muestra, predicciones);
    const salida = {
      fecha: new Date().toISOString().slice(0, 10), proveedores,
      muestra: `${muestra.length} de los 300 créditos de prueba del C2 (estratificada, semilla 40129)`,
      lotes_fallidos: lotesFallidos, ...comparacion, calidad: resultados,
    };
    fs.mkdirSync(path.join(process.cwd(), "ml", "evaluacion"), { recursive: true });
    fs.writeFileSync(path.join(process.cwd(), "ml", "evaluacion", "llm_vs_logistica.json"), JSON.stringify(salida, null, 2) + "\n");
    process.stdout.write(`\n[A6] ${JSON.stringify({ ...comparacion, lotesFallidos }, null, 2)}\n`);
    expect(comparacion.casos_respondidos).toBeGreaterThan(0);
  }, 600_000);
});
