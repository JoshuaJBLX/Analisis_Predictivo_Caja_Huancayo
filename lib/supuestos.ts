import fs from "node:fs";
import path from "node:path";

export interface Supuesto { id: string; tema: string; valor: string }

/** Lee la lista de supuestos (S-01, S-02…) de docs/SUPUESTOS.md para mostrarla en la página
 *  «Real vs simulado» (auditoría A7). El documento es la única fuente: si se agrega un supuesto
 *  allí, aparece en la pantalla sin tocar código. */
export function leerSupuestos(): Supuesto[] {
  let texto = "";
  try {
    texto = fs.readFileSync(path.join(process.cwd(), "docs", "SUPUESTOS.md"), "utf8");
  } catch {
    return [];
  }
  const limpiar = (s: string) => s.replace(/\*\*|`/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").trim();
  return texto.split(/\r?\n/)
    .filter((l) => /^\|\s*S-\d+\s*\|/.test(l))
    .map((l) => {
      const celdas = l.split("|").slice(1, -1).map((c) => c.trim());
      return { id: celdas[0], tema: limpiar(celdas[1] ?? ""), valor: limpiar(celdas[2] ?? "") };
    });
}
