/** Auditoría A7 · Honestidad de datos (plan 1.5): toda cifra real tiene fuente, todo supuesto
 *  está justificado y documentado, y el banner de prototipo dice lo que exige el plan. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { leerSupuestos } from "@/lib/supuestos";

const raiz = process.cwd();
const parametros = JSON.parse(fs.readFileSync(path.join(raiz, "config", "parametros.json"), "utf8"));
const supuestosMd = fs.readFileSync(path.join(raiz, "docs", "SUPUESTOS.md"), "utf8");
const fuentesMd = fs.readFileSync(path.join(raiz, "docs", "FUENTES.md"), "utf8");

type Valor = { ruta: string; nodo: Record<string, unknown> };
function valores(nodo: unknown, ruta = ""): Valor[] {
  if (!nodo || typeof nodo !== "object" || Array.isArray(nodo)) return [];
  const propio = "valor" in nodo ? [{ ruta, nodo: nodo as Record<string, unknown> }] : [];
  return [...propio, ...Object.entries(nodo).flatMap(([k, v]) => valores(v, ruta ? `${ruta}.${k}` : k))];
}

describe("A7 · honestidad de datos y fuentes", () => {
  const todos = valores(parametros);

  it("cada valor de config/parametros.json declara su origen (real o supuesto)", () => {
    expect(todos.length).toBeGreaterThan(80);
    for (const { ruta, nodo } of todos) expect(["real", "supuesto"], ruta).toContain(nodo.origen);
  });

  it("cada valor real cita su fuente y cada supuesto tiene justificación", () => {
    for (const { ruta, nodo } of todos) {
      if (nodo.origen === "real") expect(String(nodo.fuente ?? nodo.calculo ?? ""), ruta).not.toBe("");
      else expect(String(nodo.justificacion ?? nodo.fuente ?? ""), ruta).not.toBe("");
    }
  });

  it("las cifras reales del contexto nombran una fuente pública (SMV, PCR, SBS, tarifario o UCI)", () => {
    for (const [clave, dato] of Object.entries(parametros.contexto_real as Record<string, { origen: string; fuente?: string }>)) {
      if (dato.origen !== "real") continue;
      expect(dato.fuente ?? "", clave).toMatch(/SMV|PCR|SBS|Tarifario|tarifario|UCI|real_cmac_nov25|Memoria/);
    }
  });

  it("SUPUESTOS.md tiene S-01 a S-27 seguidos, y cada S-xx citado en la configuración existe", () => {
    const lista = leerSupuestos();
    expect(lista.map((s) => s.id)).toEqual(Array.from({ length: lista.length }, (_, i) => `S-${String(i + 1).padStart(2, "0")}`));
    expect(lista.length).toBeGreaterThanOrEqual(27);
    for (const s of lista) expect(s.tema && s.valor, s.id).toBeTruthy();
    const citados = new Set(JSON.stringify(parametros).match(/S-\d{2}/g));
    for (const id of citados) expect(lista.map((s) => s.id), `${id} citado en parametros.json`).toContain(id);
  });

  it("están documentados los supuestos que pide el prompt A7", () => {
    const temas = leerSupuestos().map((s) => `${s.tema} ${s.valor}`).join("\n");
    expect(temas).toMatch(/frecuencia/i);          // semanal/diaria (S-10)
    expect(temas).toMatch(/montos en soles/i);     // percentil DM → S/ (S-13)
    expect(temas).toMatch(/π'|calibración/i);       // π' (S-16)
    expect(temas).toMatch(/recordatorio/i);        // efecto del recordatorio (S-18)
    expect(temas).toMatch(/ratio de mora simulado/i); // mora simplificada vs SBS (S-19)
    expect(supuestosMd).toMatch(/Capital de trabajo o negocio.*Poco frecuentes/); // S-25
  });

  it("el castigo a 120 días (S-21) tiene su fuente SBS verificada", () => {
    expect(supuestosMd).toMatch(/S-21[^\n]*mayor a 120 días calendario[^\n]*SF-0002/);
    expect(fuentesMd).toMatch(/\| 35 \|[^\n]*Pérdida[^\n]*mayor a 120 días/);
    expect(parametros.contexto_real.clasificacion_deudor_sbs_dias.perdida_mas_de.valor).toBe(120);
  });

  it("la meta de mora está rotulada como propuesta del grupo, no de la Caja", () => {
    expect(parametros.meta_mora.valor_pct.origen).toBe("supuesto");
    expect(parametros.meta_mora.es_meta_oficial_de_la_caja).toBe(false);
  });

  it("los límites de recarga salen de la configuración (H-27), no del código", () => {
    expect(parametros.simulacion.recarga_min_soles.origen).toBe("supuesto");
    expect(parametros.simulacion.recarga_max_soles.origen).toBe("supuesto");
    const ruta = fs.readFileSync(path.join(raiz, "app", "api", "cliente", "recarga", "route.ts"), "utf8");
    expect(ruta).not.toMatch(/min\(50\)|max\(5000\)/);
  });

  it("el banner fijo dice prototipo académico, Universidad Continental, no oficial y datos simulados", () => {
    const layout = fs.readFileSync(path.join(raiz, "app", "layout.tsx"), "utf8");
    expect(layout).toMatch(/PROTOTIPO ACADÉMICO/i);
    expect(layout).toMatch(/Universidad Continental/);
    expect(layout).toMatch(/No es un canal oficial de Caja Huancayo/);
    expect(layout).toMatch(/SIMULADOS/i);
    expect(fs.existsSync(path.join(raiz, "public"))).toBe(false); // sin logos ni imágenes oficiales
  });
});
