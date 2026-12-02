/** Formulario 5.3 del plan (auditoría A2, H-34): preguntas en lenguaje peruano que se guardan
 *  como la categoría UCI EXACTA del modelo oficial. */
import { describe, expect, it } from "vitest";
import { artefactoLogistica } from "@/lib/ml/artifacts";
import {
  categoriaCreditosBanco, categoriaCuotaIngreso, cuotasPorMes, FEATURES_PREGUNTADAS, PREGUNTAS_53,
} from "@/lib/perfil53";

describe("formulario 5.3", () => {
  const { features_categoricas, categorias_por_feature } = artefactoLogistica();

  it("pregunta los 13 atributos y CALCULA cuota_sobre_ingreso y n_creditos_banco", () => {
    const calculados = features_categoricas.filter((f) => !FEATURES_PREGUNTADAS.includes(f));
    expect(calculados.sort()).toEqual(["cuota_sobre_ingreso", "n_creditos_banco"]);
    expect(FEATURES_PREGUNTADAS).toHaveLength(13);
  });

  it("cada respuesta es una categoría válida del modelo y cada categoría tiene su respuesta", () => {
    for (const p of PREGUNTAS_53) {
      const validas = categorias_por_feature[p.feature];
      for (const o of p.opciones) expect(validas, `${p.feature}: ${o.categoria}`).toContain(o.categoria);
      expect(new Set(p.opciones.map((o) => o.categoria))).toEqual(new Set(validas));
    }
  });

  it("'Capital de trabajo o negocio' se registra como 'Poco frecuentes' (agrupación del C2)", () => {
    const proposito = PREGUNTAS_53.find((p) => p.feature === "proposito")!;
    expect(proposito.opciones.find((o) => o.etiqueta.startsWith("Capital de trabajo"))?.categoria).toBe("Poco frecuentes");
  });

  it("calcula la categoría de cuota/ingreso con los cortes UCI", () => {
    expect(categoriaCuotaIngreso(400, 1000)).toBe("≥ 35 %");
    expect(categoriaCuotaIngreso(300, 1000)).toBe("25 a 35 %");
    expect(categoriaCuotaIngreso(220, 1000)).toBe("20 a 25 %");
    expect(categoriaCuotaIngreso(100, 1000)).toBe("< 20 %");
    expect(categoriaCuotaIngreso(50, 0)).toBe("≥ 35 %");
  });

  it("calcula los créditos en el banco contando el que se solicita", () => {
    expect(categoriaCreditosBanco(0)).toBe("1");
    expect(categoriaCreditosBanco(1)).toBe("2 a 3");
    expect(categoriaCreditosBanco(3)).toBe("4 o más");
    expect(cuotasPorMes("Diaria")).toBe(30);
    expect(cuotasPorMes("Mensual")).toBe(1);
  });
});
