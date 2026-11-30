/** Formato de cifras y fechas en pantalla (auditoría A2: H-30 TEA, H-31 fechas en hora de Lima). */
import { describe, expect, it } from "vitest";
import { fechaCorta, fechaHora, porcentaje } from "@/components/formato";

describe("formato de pantalla", () => {
  it("una TEA guardada como fracción se muestra como porcentaje real (0,2682 → 26,82 %)", () => {
    expect(porcentaje(0.2682, 2)).toBe(porcentaje(26.82, 2, true));
    expect(porcentaje(0.2682, 2)).toMatch(/^26[.,]82 %$/);
  });

  it("las marcas de tiempo se muestran con el día y la hora de Lima, no de UTC", () => {
    // 2026-11-30 02:15 UTC = 2026-11-29 21:15 en Lima.
    expect(fechaCorta("2026-11-30T02:15:00.000Z")).toBe("29/11/2026");
    expect(fechaHora("2026-11-30T02:15:00.000Z")).toBe("29/11/2026 21:15");
  });

  it("una fecha civil (AAAA-MM-DD) no se desplaza", () => {
    expect(fechaCorta("2025-01-01")).toBe("01/01/2025");
    expect(fechaHora("2025-01-01")).toBe("01/01/2025");
    expect(fechaCorta(undefined)).toBe("—");
  });
});
