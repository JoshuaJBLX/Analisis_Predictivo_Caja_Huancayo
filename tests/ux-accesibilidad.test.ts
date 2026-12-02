/** Auditoría A9 · Accesibilidad y mensajes. Pruebas estáticas y de cálculo que protegen las
 *  correcciones visuales (el recorrido completo en navegador está en docs/auditoria/09_ux_rendimiento.md):
 *  contraste WCAG de la paleta (H-79), letra mínima de 12 px (H-80), un solo h1 por página (H-84),
 *  estados de carga/error/404 en español (H-81), mensajes de validación en español (H-18) y la
 *  condición de «puesta al día» que usa el aviso (H-82). */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { resumenValidacion } from "@/lib/validacion";
import { estadoPuestaAlDia } from "@/lib/generador/ponerAlDia";
import { VERSION_KPI } from "@/lib/generador/kpis";
import { hoyLima, sumarDias } from "@/lib/config";
import type { Database } from "@/lib/types";

const raiz = process.cwd();
const leer = (f: string) => fs.readFileSync(path.join(raiz, f), "utf8");
function tsx(dir: string): string[] {
  return fs.readdirSync(path.join(raiz, dir), { withFileTypes: true }).flatMap((e) => {
    const ruta = path.join(dir, e.name);
    return e.isDirectory() ? tsx(ruta) : ruta.endsWith(".tsx") ? [ruta] : [];
  });
}
const ARCHIVOS = [...tsx("app"), ...tsx("components")];

// --- Contraste WCAG 2.x ---------------------------------------------------------------
type Rgb = [number, number, number];
const hex = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
const mezcla = (a: Rgb, b: Rgb, pa: number): Rgb => a.map((v, i) => v * pa + b[i] * (1 - pa)) as Rgb;
const lum = (c: Rgb) => {
  const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
};
const contraste = (a: Rgb, b: Rgb) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const css = leer("app/globals.css");
const token = (nombre: string) => hex(new RegExp(`--rs-${nombre}:\\s*(#[0-9A-Fa-f]{6})`).exec(css)![1]);

describe("A9 · contraste de la paleta C2 (H-79)", () => {
  const fondo = token("fondo");
  const superficie = mezcla(fondo, token("celeste"), 0.86); // color-mix(fondo 86 %, celeste 14 %)
  const fondos: [string, Rgb][] = [
    ["fondo", fondo],
    ["superficie", superficie],
    ["etiqueta «dato simulado» (coral 15 %)", mezcla(token("coral"), superficie, 0.15)],
    ["banda Alto / vencida (riesgo 25 %)", mezcla(token("riesgo"), superficie, 0.25)],
    ["aviso de riesgo (riesgo 15 %)", mezcla(token("riesgo"), superficie, 0.15)],
    ["«Factores que suben» (coral 5 %)", mezcla(token("coral"), superficie, 0.05)],
  ];

  it("el coral de TEXTO llega a 4,5:1 (AA) sobre todos los fondos donde se usa", () => {
    for (const [nombre, f] of fondos) expect(contraste(token("coral-claro"), f), nombre).toBeGreaterThanOrEqual(4.5);
  });

  it("el coral del plan (#FF4D5E) no alcanzaba 4,5:1 como texto: por eso existe el tono claro", () => {
    expect(contraste(token("coral"), fondos[3][1])).toBeLessThan(4.5);
    expect(css).toMatch(/--rs-coral:\s*#FF4D5E/); // el color del plan se conserva para rellenos y gráficos
  });

  it("los textos normales y suaves cumplen 4,5:1 sobre fondo y superficie", () => {
    for (const t of ["texto", "texto-suave", "celeste", "verde", "dorado"]) {
      expect(contraste(token(t), superficie), t).toBeGreaterThanOrEqual(4.5);
      expect(contraste(token(t), fondo), t).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("ninguna pantalla usa el coral del plan ni el rojo institucional como color de texto", () => {
    for (const f of ARCHIVOS) {
      expect(leer(f), f).not.toMatch(/\btext-coral(?![-\w])|\btext-riesgo(?![-\w])/);
    }
  });

  it("el gráfico usa la paleta C2 y ejes legibles", () => {
    const g = leer("components/grafico-mora.tsx");
    expect(g).not.toMatch(/#e2e8f0|#64748b|#f59e0b|#2563eb/i);
    expect(contraste(hex("#A9BFD6"), superficie)).toBeGreaterThanOrEqual(4.5);
    expect(g).toMatch(/role="img"/);
  });
});

describe("A9 · tamaño de letra (H-80)", () => {
  it("los encabezados de tabla miden al menos 12 px y no quedan tamaños de 10–11 px", () => {
    const th = /\.tabla-datos th \{[^}]*font-size:\s*([\d.]+)rem/.exec(css);
    expect(Number(th![1]) * 16).toBeGreaterThanOrEqual(12);
    for (const f of ARCHIVOS) {
      const texto = leer(f);
      expect(texto, f).not.toMatch(/text-\[(?:[0-9]|1[01])px\]/);
      expect(texto, f).not.toMatch(/fontSize:\s*(?:[0-9]|1[01])\b/);
    }
  });
});

describe("A9 · estructura y estados de página (H-78, H-81, H-84)", () => {
  it("las tarjetas y la grilla de la ficha no se estiran con tablas anchas en el celular", () => {
    expect(leer("components/ui.tsx")).toMatch(/tarjeta-sombra min-w-0/);
    expect(leer("components/analista/buscador-clientes.tsx")).toMatch(/grid grid-cols-1 gap-4/);
  });

  it("un solo h1 por página: los diseños de rol no tienen h1 y cada página trae el suyo", () => {
    for (const rol of ["admin", "analista", "cliente"]) {
      expect(leer(`app/${rol}/layout.tsx`), rol).not.toMatch(/<h1/);
      for (const f of tsx(`app/${rol}`).filter((x) => x.endsWith("page.tsx"))) {
        expect(/<Seccion|<h1/.test(leer(f)), f).toBe(true);
      }
    }
    for (const f of ["app/login/page.tsx", "app/registro/page.tsx"]) expect(leer(f), f).toMatch(/<h1/);
  });

  it("hay pantallas de carga por rol y páginas de error y 404 en español", () => {
    for (const rol of ["admin", "analista", "cliente"]) expect(leer(`app/${rol}/loading.tsx`)).toMatch(/PantallaCargando/);
    expect(leer("components/pantalla-cargando.tsx")).toMatch(/role="status"/);
    expect(leer("app/not-found.tsx")).toMatch(/Página no encontrada/);
    const error = leer("app/error.tsx");
    expect(error).toMatch(/No se pudo cargar esta página/);
    expect(error).toMatch(/retry\(\)/); // API de Next.js 16
    expect(leer("app/global-error.tsx")).toMatch(/<html lang="es">/);
  });

  it("los buscadores de las tablas tienen nombre accesible", () => {
    expect(leer("components/filtros-url.tsx")).toMatch(/aria-label=\{etiqueta\}/);
    expect(leer("components/analista/panel-ia.tsx")).toMatch(/aria-label="Pregunta para el asistente de IA"/);
  });
});

describe("A9 · mensajes de validación en español (H-18)", () => {
  const esquema = z.object({
    monto: z.number().min(50).max(5000),
    n_clientes: z.number().int().min(50).max(300),
    email: z.email(),
    password: z.string().min(8),
    frecuencia: z.enum(["Mensual", "Quincenal"]),
    solicitud_id: z.uuid(),
    region: z.string().min(1),
  });

  it("dice qué campo corregir, en español y sin términos en inglés", () => {
    const r = esquema.safeParse({ monto: 25, n_clientes: 301, email: "no", password: "123", frecuencia: "Anual", solicitud_id: "x", region: "" });
    expect(r.success).toBe(false);
    const todos = r.error!.issues.map((i) => i.message).join(" | ");
    expect(todos).not.toMatch(/too small|too big|expected|invalid|required|received/i);
    expect(resumenValidacion(r.error!)).toBe("Revisa los datos: El monto debe ser como mínimo 50. El número de clientes debe ser como máximo 300. El correo debe ser un correo válido (ejemplo: nombre@dominio.pe). (y 4 más)");
    const mensajes = Object.fromEntries(r.error!.issues.map((i) => [i.path.join("."), i.message]));
    expect(mensajes.password).toBe("debe tener al menos 8 caracteres");
    expect(mensajes.frecuencia).toBe("debe ser una de estas opciones: Mensual, Quincenal");
    expect(mensajes.solicitud_id).toBe("no es un identificador válido");
    expect(mensajes.region).toBe("no puede quedar en blanco");
  });

  it("campo faltante y frases propias del esquema se leen bien", () => {
    const faltante = z.object({ monto: z.number() }).safeParse({});
    expect(resumenValidacion(faltante.error!)).toBe("Revisa los datos: El monto: Falta completar este dato.");
    const propia = z.object({ ingreso_mensual_soles: z.number().min(100, "El ingreso mensual debe ser de al menos S/ 100") }).safeParse({ ingreso_mensual_soles: 5 });
    expect(resumenValidacion(propia.error!)).toBe("Revisa los datos: El ingreso mensual debe ser de al menos S/ 100.");
  });
});

describe("A9 · condición de «puesta al día» del aviso (H-82)", () => {
  const base = (ultima: string, version = VERSION_KPI, clientes = 1) => ({
    estado_sistema: [{ id: "estado-unico", ultima_fecha_procesada: ultima, lock: false, version_modelo_activo: "x", version_kpi: version, created_at: "" }],
    clientes: Array.from({ length: clientes }, () => ({})),
  }) as unknown as Database;

  it("al día solo si la última fecha es hoy y los KPI usan la definición vigente", () => {
    const hoy = hoyLima();
    expect(estadoPuestaAlDia(base(hoy)).alDia).toBe(true);
    expect(estadoPuestaAlDia(base(sumarDias(hoy, -1)))).toMatchObject({ alDia: false, ultimaFecha: sumarDias(hoy, -1) });
    expect(estadoPuestaAlDia(base(hoy, "version-vieja")).alDia).toBe(false);
    expect(estadoPuestaAlDia(base(sumarDias(hoy, -9), VERSION_KPI, 0)).alDia).toBe(true); // sin clientes no hay nada que avanzar
  });
});
