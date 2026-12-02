/** Auditoría A4 · Coherencia del generador y de la "puesta al día" (PLAN_AUDITORIA, Prompt A4).
 *  Corre en modo local, en carpetas temporales. Por defecto usa 150 clientes para que sea rápida;
 *  para la corrida completa de la auditoría:  $env:RS_N_GENERADOR = "300"; npx vitest run tests/generador.test.ts
 *  Además de aprobar/fallar, imprime las mediciones que van al informe docs/auditoria/04_generador.md. */
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/types";

const N = Number(process.env.RS_N_GENERADOR ?? 150);
const SEMILLA = 40129;
const DIAS_AVANCE = 75;
/** Auditoría A12 (H-97): la cartera se genera hasta «hoy» y, con 150 clientes (≈ 20 morosos
 *  latentes), la mora de un día concreto varía mucho según la fecha del reloj (30/11: 6,0 % ·
 *  01/12: 2,5 % · 02/12: 0,0 % · 03/12: 5,9 %). La prueba fallaba o pasaba según el día en que
 *  se corría. Ahora usa siempre el mismo «hoy»: la fecha de la auditoría A4. En producción la
 *  cartera no se regenera cada día: avanza con la puesta al día, así que no tiene este salto. */
const HOY_FIJO = new Date("2026-11-30T17:00:00Z"); // 12:00 en Lima
function congelarHoy(): void {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(HOY_FIJO);
}
const origen = process.cwd();
const temporales: string[] = [];

type Modulos = {
  store: typeof import("@/lib/db/store");
  cartera: typeof import("@/lib/generador/cartera");
  ponerAlDia: typeof import("@/lib/generador/ponerAlDia");
  config: typeof import("@/lib/config");
  predict: typeof import("@/lib/ml/predict");
  kpis: typeof import("@/lib/generador/kpis");
};

/** Prepara una base local vacía en una carpeta temporal y carga módulos nuevos que la usan. */
async function entorno(): Promise<Modulos> {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "rs-generador-"));
  temporales.push(tmp);
  fs.mkdirSync(path.join(tmp, "config"), { recursive: true });
  fs.mkdirSync(path.join(tmp, "data"), { recursive: true });
  fs.copyFileSync(path.join(origen, "config", "parametros.json"), path.join(tmp, "config", "parametros.json"));
  fs.cpSync(path.join(origen, "ml", "artifacts"), path.join(tmp, "ml", "artifacts"), { recursive: true });
  process.chdir(tmp);
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  vi.resetModules();
  const m: Modulos = {
    store: await import("@/lib/db/store"),
    cartera: await import("@/lib/generador/cartera"),
    ponerAlDia: await import("@/lib/generador/ponerAlDia"),
    config: await import("@/lib/config"),
    predict: await import("@/lib/ml/predict"),
    kpis: await import("@/lib/generador/kpis"),
  };
  await m.store.asegurarInicializado();
  return m;
}

const TABLAS_NEGOCIO = ["clientes", "billeteras", "solicitudes", "prestamos", "cuotas", "movimientos", "kpi_diario"] as const;
const CAMPOS_VOLATILES = new Set(["created_at", "actualizado_al"]);

/** Huella del contenido de negocio: los UUID y las marcas de tiempo de creación cambian en cada
 *  corrida, así que se reemplazan por su orden de aparición (que sí es determinista). */
function huella(db: Database): string {
  const alias = new Map<string, string>();
  const esUuid = (v: unknown) => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-/.test(v);
  const limpio = TABLAS_NEGOCIO.map((t) => (db[t] as unknown as Record<string, unknown>[]).map((fila) =>
    Object.fromEntries(Object.entries(fila).filter(([k]) => !CAMPOS_VOLATILES.has(k)).map(([k, v]) => {
      if (esUuid(v)) {
        if (!alias.has(v as string)) alias.set(v as string, `#${alias.size}`);
        return [k, alias.get(v as string)];
      }
      return [k, v];
    }))));
  return createHash("sha256").update(JSON.stringify(limpio)).digest("hex");
}

const diasEntre = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
const SALIDAS = new Set(["egreso", "pago_cuota"]);

let base: Modulos;
let db: Database;
let hoy = "";
let inicio = "";

beforeAll(async () => {
  congelarHoy();
  base = await entorno();
  await base.cartera.generarCorrida({ n_clientes: N, semilla: SEMILLA, admin_id: "auditoria-a4" });
  db = structuredClone(await base.store.leerBase());
  hoy = base.config.hoyLima();
  inicio = base.config.obtenerParametros().fecha_inicio;
  process.chdir(origen);
}, 300_000);

afterAll(() => {
  vi.useRealTimers();
  process.chdir(origen);
  for (const t of temporales) fs.rmSync(t, { recursive: true, force: true });
});

describe(`A4 · generador (${N} clientes, semilla ${SEMILLA})`, () => {
  it("determinismo: misma semilla y parámetros → mismos datos; otra semilla → otros", async () => {
    const otra = await entorno();
    await otra.cartera.generarCorrida({ n_clientes: N, semilla: SEMILLA, admin_id: "auditoria-a4" });
    const repetida = await otra.store.leerBase();
    const distinta = await entorno();
    await distinta.cartera.generarCorrida({ n_clientes: N, semilla: SEMILLA + 1, admin_id: "auditoria-a4" });
    const otraSemilla = await distinta.store.leerBase();
    process.chdir(origen);
    expect(huella(repetida)).toBe(huella(db));
    expect(huella(otraSemilla)).not.toBe(huella(db));
  }, 300_000);

  it("fechas: nada antes del inicio ni después de hoy; ningún pago antes de su cuota o del desembolso", () => {
    const prestamos = new Map(db.prestamos.map((p) => [p.id, p]));
    const cuotas = new Map(db.cuotas.map((c) => [c.id, c]));
    const dias = new Map(base.config.obtenerParametros().frecuencias.map((f) => [f.codigo, f.dias_entre_cuotas]));
    for (const m of db.movimientos) {
      expect(m.fecha >= inicio && m.fecha <= hoy, `movimiento ${m.tipo} ${m.fecha}`).toBe(true);
      if (m.tipo === "pago_cuota") {
        const c = cuotas.get(m.cuota_id ?? "");
        expect(c, "pago sin cuota").toBeDefined();
        expect(m.fecha >= c!.fecha_vencimiento, "pago antes del vencimiento").toBe(true);
        expect(m.fecha >= prestamos.get(c!.prestamo_id)!.fecha_desembolso, "pago antes del desembolso").toBe(true);
      }
    }
    for (const p of db.prestamos) expect(p.fecha_desembolso >= inicio && p.fecha_desembolso <= hoy).toBe(true);
    for (const s of db.solicitudes) {
      const f = base.config.fechaLimaDe(s.created_at);
      expect(f >= inicio && f <= hoy, `solicitud ${f}`).toBe(true);
    }
    for (const c of db.cuotas) {
      const p = prestamos.get(c.prestamo_id)!;
      expect(diasEntre(p.fecha_desembolso, c.fecha_vencimiento), "vencimiento según la frecuencia").toBe(c.numero * (dias.get(p.frecuencia) ?? 30));
      if (c.fecha_pago) expect(c.fecha_pago >= c.fecha_vencimiento && c.fecha_pago <= hoy).toBe(true);
    }
    for (const cl of db.clientes) {
      expect(cl.fecha_registro >= inicio && cl.fecha_registro <= hoy).toBe(true);
      const primero = db.prestamos.filter((p) => p.cliente_id === cl.id).map((p) => p.fecha_desembolso).sort()[0];
      if (primero) expect(cl.fecha_registro <= primero, "registro después del primer desembolso").toBe(true);
    }
  });

  it("la edad coincide con la fecha de nacimiento (a la fecha de hoy)", () => {
    for (const cl of db.clientes) {
      const [a, m, d] = cl.fecha_nacimiento.split("-").map(Number);
      const [ha, hm, hd] = hoy.split("-").map(Number);
      const edad = ha - a - (hm < m || (hm === m && hd < d) ? 1 : 0);
      expect(edad, `${cl.codigo}: nació ${cl.fecha_nacimiento}`).toBe(cl.edad);
    }
  });

  it("amortización: capital suma el monto, cuota según la TEA y la frecuencia, intereses ≥ 0", () => {
    const porPrestamo = new Map<string, Database["cuotas"]>();
    for (const c of db.cuotas) porPrestamo.set(c.prestamo_id, [...(porPrestamo.get(c.prestamo_id) ?? []), c]);
    for (const p of db.prestamos) {
      const cs = (porPrestamo.get(p.id) ?? []).sort((x, y) => x.numero - y.numero);
      expect(cs).toHaveLength(p.n_cuotas);
      const capital = cs.reduce((s, c) => s + c.capital, 0);
      expect(Math.abs(capital - p.monto), `capital de ${p.id}`).toBeLessThan(0.005);
      const esperada = base.predict.calcularCuota(p.monto, p.tea, p.frecuencia, p.n_cuotas);
      for (const c of cs.slice(0, -1)) expect(Math.abs(c.monto - esperada)).toBeLessThanOrEqual(0.011);
      for (const c of cs) {
        expect(c.interes).toBeGreaterThanOrEqual(0);
        expect(Math.abs(c.capital + c.interes - c.monto)).toBeLessThan(0.011);
      }
    }
  });

  it("billetera: saldo = suma de movimientos, nunca negativo; cada cuota pagada tiene su movimiento", () => {
    const porBilletera = new Map<string, Database["movimientos"]>();
    for (const m of db.movimientos) porBilletera.set(m.billetera_id, [...(porBilletera.get(m.billetera_id) ?? []), m]);
    for (const b of db.billeteras) {
      const movs = porBilletera.get(b.id) ?? [];
      const suma = movs.reduce((s, m) => s + (SALIDAS.has(m.tipo) ? -m.monto : m.monto), 0);
      expect(Math.abs(suma - b.saldo), `billetera ${b.id}`).toBeLessThan(0.01);
      expect(b.saldo).toBeGreaterThanOrEqual(0);
      for (const m of movs) expect(m.saldo_resultante).toBeGreaterThanOrEqual(0);
    }
    const pagos = new Map<string, number>();
    for (const m of db.movimientos) if (m.tipo === "pago_cuota") pagos.set(m.cuota_id!, (pagos.get(m.cuota_id!) ?? 0) + 1);
    for (const c of db.cuotas) {
      const pagada = c.estado === "pagada" || c.estado === "pagada_tarde";
      expect(pagos.get(c.id) ?? 0, `cuota ${c.id} (${c.estado})`).toBe(pagada ? 1 : 0);
    }
  });

  it("perfil coherente con lo generado: créditos en el banco, cuota/ingreso y retrasos", () => {
    const RATIO: Record<string, [number, number]> = {
      "< 20 %": [0, 0.20], "20 a 25 %": [0.20, 0.25], "25 a 35 %": [0.25, 0.35], "≥ 35 %": [0.35, 1],
    };
    // Plan 5.2.7: 1 a 3 préstamos desde 2025. Con "4 o más", el resto es anterior a 2025 (no se simula).
    const RANGO_CREDITOS: Record<string, [number, number]> = { "1": [1, 1], "2 a 3": [2, 3], "4 o más": [3, 3] };
    let fueraCreditos = 0, fueraRatio = 0, retrasosSinEvidencia = 0, conRetrasos = 0, retrasosSinAnterior = 0, ingresoSobreMax = 0;
    const ingresoMax = base.config.obtenerParametros().simulacion.ingreso_max_soles;
    for (const cl of db.clientes) {
      const prestamos = db.prestamos.filter((p) => p.cliente_id === cl.id).sort((a, b) => a.fecha_desembolso.localeCompare(b.fecha_desembolso));
      const [min, max] = RANGO_CREDITOS[cl.n_creditos_banco] ?? [1, 99];
      if (prestamos.length < min || prestamos.length > max) fueraCreditos++;
      const cuotaMensual = Math.max(...prestamos.map((p) => {
        const c = db.cuotas.find((x) => x.prestamo_id === p.id)!;
        return c.monto * (30 / (base.config.obtenerParametros().frecuencias.find((f) => f.codigo === p.frecuencia)?.dias_entre_cuotas ?? 30));
      }));
      const ratio = cuotaMensual / cl.ingreso_mensual_soles;
      const [rb, ra] = RATIO[cl.cuota_sobre_ingreso] ?? [0, 1];
      if (ratio < rb - 0.005 || ratio > ra + 0.005) fueraRatio++;
      if (cl.ingreso_mensual_soles > ingresoMax) ingresoSobreMax++;
      if (cl.historial_crediticio === "Retrasos en el pasado") {
        conRetrasos++;
        // Plan 5.2.7: al menos un préstamo ANTERIOR con atrasos. Si la línea de tiempo no dejó
        // lugar a un préstamo anterior, el atraso debe verse en el préstamo actual.
        const anteriores = prestamos.slice(0, -1).map((p) => p.id);
        const conAtraso = (ids: string[]) => db.cuotas.some((c) => ids.includes(c.prestamo_id) && c.dias_atraso > 0);
        if (anteriores.length === 0) retrasosSinAnterior++;
        const actualSinCuotasVencidas = !db.cuotas.some((c) => c.prestamo_id === prestamos.at(-1)!.id && c.fecha_vencimiento <= hoy);
        if (anteriores.length ? !conAtraso(anteriores) : !(conAtraso([prestamos.at(-1)!.id]) || actualSinCuotasVencidas)) retrasosSinEvidencia++;
      }
    }
    process.stdout.write(`
[A4] perfil: créditos fuera de su categoría ${fueraCreditos}/${db.clientes.length} · cuota/ingreso fuera de rango ${fueraRatio}/${db.clientes.length} · "Retrasos en el pasado" sin evidencia ${retrasosSinEvidencia}/${conRetrasos} (sin préstamo anterior: ${retrasosSinAnterior}) · ingreso > S/ ${ingresoMax}: ${ingresoSobreMax}
`);
    expect(fueraCreditos).toBe(0);
    expect(fueraRatio).toBe(0);
    expect(retrasosSinEvidencia).toBe(0);
    expect(ingresoSobreMax, "S-12: ingreso máximo").toBe(0);
  });

  it("distribuciones: mezcla de productos ≈ parámetros; montos y plazos dentro del producto", () => {
    const parametros = base.config.obtenerParametros();
    const productos = new Map(parametros.productos.map((p) => [p.id, p]));
    const actuales = db.clientes.map((cl) => db.prestamos.filter((p) => p.cliente_id === cl.id).at(-1)!);
    const lineas: string[] = [];
    for (const prod of parametros.productos.filter((p) => p.activo !== false)) {
      const real = actuales.filter((p) => p.producto_id === prod.id).length / actuales.length;
      lineas.push(`${prod.codigo} ${(real * 100).toFixed(1)} % (parámetro ${prod.mezcla_pct} %)`);
      expect(Math.abs(real * 100 - prod.mezcla_pct), prod.codigo).toBeLessThan(Math.max(6, 3 * Math.sqrt(prod.mezcla_pct * (100 - prod.mezcla_pct) / actuales.length)));
    }
    const montos = actuales.map((p) => p.monto).sort((a, b) => a - b);
    const ticket = parametros.simulacion.ticket_promedio_real;
    const mediaMontos = montos.reduce((s2, v) => s2 + v, 0) / montos.length;
    process.stdout.write(`
[A4] montos del préstamo actual: media S/ ${Math.round(mediaMontos)} · mediana S/ ${montos[Math.floor(montos.length / 2)]} (ticket real S/ ${ticket})
`);
    // S-13: anclado al ticket real (la truncación por producto y la capacidad de pago lo mueven).
    expect(mediaMontos).toBeGreaterThan(ticket * 0.5);
    expect(mediaMontos).toBeLessThan(ticket * 2);
    const frecuencias = Object.entries(Object.groupBy(actuales, (p) => p.frecuencia)).map(([f, l]) => `${f} ${l!.length}`);
    process.stdout.write(`
[A4] mezcla: ${lineas.join(" · ")}
`);
    process.stdout.write(`
[A4] frecuencias del préstamo actual: ${frecuencias.join(" · ")}
`);
    for (const p of db.prestamos) {
      const prod = productos.get(p.producto_id)!;
      expect(p.monto >= prod.monto_min_soles && p.monto <= prod.monto_max_soles, `monto ${p.monto} en ${prod.codigo}`).toBe(true);
      expect(p.plazo_meses >= prod.plazo_min_meses && p.plazo_meses <= prod.plazo_max_meses, `plazo ${p.plazo_meses} en ${prod.codigo}`).toBe(true);
      expect(prod.frecuencias_permitidas).toContain(p.frecuencia);
      expect(p.tea >= prod.tea_min && p.tea <= prod.tea_max).toBe(true);
    }
  });

  it("mora simulada razonable con el π' por defecto y sin pagadores en mora", () => {
    const kpi = db.kpi_diario.find((k) => k.fecha === hoy)!;
    const pagadoresEnMora = db.prestamos.filter((p) => p.estado === "en_mora" && p.destino_latente === "pagador").length;
    const saldos = new Map(db.billeteras.map((b) => [b.cliente_id, b.saldo]));
    // Cobertura en MESES de cuotas (saldo / cuota mensual equivalente): con cuotas diarias, la
    // cobertura "en cuotas" es 30 veces mayor aunque el cliente tenga el mismo colchón.
    const diasFrecuencia = new Map(base.config.obtenerParametros().frecuencias.map((f) => [f.codigo, f.dias_entre_cuotas]));
    const coberturas = db.prestamos.flatMap((p) => {
      const proxima = db.cuotas.filter((c) => c.prestamo_id === p.id && c.estado === "pendiente").sort((a, b) => a.numero - b.numero)[0];
      return proxima ? [(saldos.get(p.cliente_id) ?? 0) / (proxima.monto * 30 / (diasFrecuencia.get(p.frecuencia) ?? 30))] : [];
    }).sort((a, b) => a - b);
    const pct = (q: number) => coberturas[Math.floor(q * (coberturas.length - 1))];
    process.stdout.write(`
[A4] mora de hoy ${kpi.mora_simulada.toFixed(2)} % (real CMAC Huancayo 4,44 %) · pagadores en mora ${pagadoresEnMora} · billetera en meses de cuotas: mediana ${pct(0.5).toFixed(1)}, p90 ${pct(0.9).toFixed(1)}, máx ${coberturas.at(-1)!.toFixed(1)}
`);
    // kpi_diario guarda la mora en puntos porcentuales (5,4 = 5,4 %).
    expect(kpi.mora_simulada).toBeGreaterThan(0.5);
    expect(kpi.mora_simulada).toBeLessThan(15);
    expect(pagadoresEnMora).toBe(0);
    expect(pct(0.9), "H-39: la billetera no debe guardar el préstamo entero ni años de ahorro").toBeLessThan(6);
  });

  it("solicitudes generadas con factores explicativos (H-38)", () => {
    const sinFactores = db.solicitudes.filter((s) => s.factores.length === 0).length;
    expect(sinFactores).toBe(0);
  });

  it("volumen: filas por cliente y estimación previa", () => {
    const filas = TABLAS_NEGOCIO.reduce((s, t) => s + (db[t] as unknown[]).length, 0);
    const estimado = base.cartera.estimarFilas(N).filas;
    const porTabla = TABLAS_NEGOCIO.map((t) => `${t} ${((db[t] as unknown[]).length / N).toFixed(1)}`).join(" · ");
    process.stdout.write(`
[A4] filas por cliente: ${porTabla}
`);
    process.stdout.write(`
[A4] volumen: ${filas} filas para ${N} clientes (${(filas / N).toFixed(1)} por cliente); estimación previa ${estimado}
`);
    expect(Math.abs(estimado - filas) / filas).toBeLessThan(0.15);
  });
});

describe("A4 · «solo agrega»", () => {
  it("una segunda corrida no modifica ni borra clientes previos, generados o registrados", async () => {
    const m = await entorno();
    await m.store.mutarBase((d) => {
      d.clientes.push({ ...structuredClone(db.clientes[0]), id: "cliente-manual", codigo: "CLI-MANUAL", origen: "registrado", corrida_id: undefined });
      d.billeteras.push({ ...structuredClone(db.billeteras[0]), id: "billetera-manual", cliente_id: "cliente-manual", saldo: 100 });
    });
    await m.cartera.generarCorrida({ n_clientes: Math.min(N, 80), semilla: 11, admin_id: "auditoria-a4" });
    const antes = structuredClone(await m.store.leerBase());
    await m.cartera.generarCorrida({ n_clientes: Math.min(N, 80), semilla: 12, admin_id: "auditoria-a4" });
    const despues = await m.store.leerBase();
    process.chdir(origen);
    for (const t of ["clientes", "billeteras", "solicitudes", "prestamos", "cuotas", "movimientos"] as const) {
      const nuevos = new Map((despues[t] as unknown as { id: string }[]).map((f) => [f.id, f]));
      for (const fila of antes[t] as unknown as { id: string }[]) expect(nuevos.get(fila.id), `${t} ${fila.id}`).toEqual(fila);
      expect(despues[t].length).toBeGreaterThan(antes[t].length);
    }
  }, 300_000);
});

describe("A4 · puesta al día", () => {
  it("por lotes, con bloqueo, idempotente y sin pagos duplicados", async () => {
    const m = await entorno();
    await m.cartera.generarCorrida({ n_clientes: Math.min(N, 100), semilla: SEMILLA, admin_id: "auditoria-a4" });
    const inicial = await m.store.leerBase();
    const moraInicial = inicial.kpi_diario.find((k) => k.fecha === m.config.hoyLima())!.mora_simulada;
    vi.setSystemTime(new Date(HOY_FIJO.getTime() + DIAS_AVANCE * 86400000));
    const hoyFuturo = m.config.hoyLima();
    const t0 = performance.now();
    // Dos llamadas simultáneas: la segunda espera el bloqueo y continúa donde quedó la primera.
    const [a, b] = await Promise.all([m.ponerAlDia.ponerAlDia(), m.ponerAlDia.ponerAlDia()]);
    const ms = performance.now() - t0;
    expect(a.procesados + b.procesados).toBe(DIAS_AVANCE);
    expect(Math.max(a.procesados, b.procesados)).toBe(60); // lote máximo: retoma en la siguiente llamada
    const despues = structuredClone(await m.store.leerBase());
    const otra = await m.ponerAlDia.ponerAlDia();
    expect(otra.procesados).toBe(0);
    expect(huella(await m.store.leerBase())).toBe(huella(despues));
    congelarHoy();
    process.chdir(origen);

    const estado = despues.estado_sistema[0];
    expect(estado.ultima_fecha_procesada).toBe(hoyFuturo);
    const pagos = new Map<string, number>();
    for (const mv of despues.movimientos) if (mv.tipo === "pago_cuota") pagos.set(mv.cuota_id!, (pagos.get(mv.cuota_id!) ?? 0) + 1);
    expect(Math.max(...pagos.values())).toBe(1);
    const fechasKpi = despues.kpi_diario.map((k) => k.fecha);
    expect(new Set(fechasKpi).size).toBe(fechasKpi.length);
    const ingresos = despues.movimientos.filter((mv) => mv.tipo === "ingreso").map((mv) => `${mv.billetera_id}|${mv.fecha}`);
    expect(new Set(ingresos).size).toBe(ingresos.length);
    // Ninguna cuota queda "pendiente" con el vencimiento ya pasado: se pagó o se marcó vencida.
    expect(despues.cuotas.filter((c) => c.estado === "pendiente" && c.fecha_vencimiento <= hoyFuturo)).toHaveLength(0);
    for (const bl of despues.billeteras) {
      const suma = despues.movimientos.filter((mv) => mv.billetera_id === bl.id).reduce((s, mv) => s + (SALIDAS.has(mv.tipo) ? -mv.monto : mv.monto), 0);
      expect(Math.abs(suma - bl.saldo)).toBeLessThan(0.01);
    }
    const pagadoresEnMora = despues.prestamos.filter((p) => p.estado === "en_mora" && p.destino_latente === "pagador").length;
    // S-27: los buenos pagadores que terminan renuevan; la cartera no se vacía y la mora no se dispara.
    const renovaciones = despues.solicitudes.filter((sol) => sol.motivo?.includes("S-27"));
    expect(renovaciones.length).toBeGreaterThan(0);
    for (const sol of renovaciones) expect(sol.factores.length).toBeGreaterThan(0);
    const moraFinal = despues.kpi_diario.find((k) => k.fecha === hoyFuturo)!.mora_simulada;
    expect(moraFinal).toBeLessThan(12);
    expect(pagadoresEnMora).toBe(0);
    process.stdout.write(`
[A4] puesta al día: ${DIAS_AVANCE} días en ${Math.round(ms)} ms (${Math.min(N, 100)} clientes) · lotes ${a.procesados}+${b.procesados} · mora ${moraInicial.toFixed(2)} % → ${despues.kpi_diario.find((k) => k.fecha === hoyFuturo)!.mora_simulada.toFixed(2)} % en ${DIAS_AVANCE} días · pagadores en mora ${pagadoresEnMora} · renovaciones ${renovaciones.length}
`);
  }, 300_000);
});

describe("A4 · corrida sobre una cartera que no estaba al día", () => {
  it("primero pone al día la cartera previa: ninguna cuota vieja queda pendiente con el vencimiento pasado", async () => {
    const m = await entorno();
    await m.cartera.generarCorrida({ n_clientes: 60, semilla: 21, admin_id: "auditoria-a4" });
    const viejos = new Set((await m.store.leerBase()).prestamos.map((p) => p.id));
    vi.setSystemTime(new Date(HOY_FIJO.getTime() + 20 * 86400000));
    const hoyFuturo = m.config.hoyLima();
    await m.cartera.generarCorrida({ n_clientes: 60, semilla: 22, admin_id: "auditoria-a4" });
    const d = await m.store.leerBase();
    congelarHoy();
    process.chdir(origen);
    const atascadas = d.cuotas.filter((c) => viejos.has(c.prestamo_id) && c.estado === "pendiente" && c.fecha_vencimiento <= hoyFuturo);
    expect(atascadas).toHaveLength(0);
    expect(d.estado_sistema[0].ultima_fecha_procesada).toBe(hoyFuturo);
    const fechasKpi = d.kpi_diario.map((k) => k.fecha);
    expect(new Set(fechasKpi).size).toBe(fechasKpi.length);
  }, 300_000);
});

describe("A4 · reinversión del excedente (S-26)", () => {
  it("deja en la billetera la reserva de medio mes de ingreso y no toca saldos menores", async () => {
    const { movimientoReinversion } = await import("@/lib/generador/billetera");
    const mov = movimientoReinversion("b1", "2026-01-20", 5000, 3000, 0.5);
    expect(mov?.monto).toBe(3500);
    expect(mov?.saldo_resultante).toBe(1500);
    expect(movimientoReinversion("b1", "2026-01-20", 1200, 3000, 0.5)).toBeNull();
    expect(movimientoReinversion("b1", "2026-01-20", 1200, 0, 0.5)).toBeNull();
  });
});

describe("A4 · aviso de tamaño de la base", () => {
  it("considera lo que ya está guardado, no solo la corrida nueva", async () => {
    const { estimarFilas } = await import("@/lib/generador/cartera");
    expect(estimarFilas(300).aviso).toBeNull();
    // Con ~1 millón de filas ya guardadas, una corrida más deja la base cerca de 480 MB.
    const lleno = estimarFilas(300, 1_000_000);
    expect(lleno.mbBaseDespues).toBeGreaterThan(450);
    expect(lleno.aviso).toMatch(/500 MB/);
  });
});
