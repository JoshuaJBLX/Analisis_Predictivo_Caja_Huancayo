/** Auditoría A9 (H-76, H-77) · Paginación y filtros en el servidor para «Cartera y cobranza» y
 *  «Solicitudes». Se comprueba que (1) cada página trae como máximo 50 cuotas / 20 solicitudes,
 *  (2) unir todas las páginas da EXACTAMENTE la lista que antes se mandaba completa, (3) la ficha
 *  del cliente es igual a la que armaba la versión anterior y (4) lo que viaja al navegador es
 *  pequeño y nunca incluye `destino_latente`. Cartera generada en modo local (sin Supabase). */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/types";
import { normalizar, opcionUrl, paginaUrl, paginar, textoUrl } from "@/lib/paginacion";

const origen = process.cwd();
let tmp = "";
let db: Database;
let hoy = "";
let vistas: typeof import("@/lib/vistas/cartera");
let bandeja: typeof import("@/lib/vistas/solicitudes");

beforeAll(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "rs-paginacion-"));
  fs.mkdirSync(path.join(tmp, "config"), { recursive: true });
  fs.mkdirSync(path.join(tmp, "data"), { recursive: true });
  fs.copyFileSync(path.join(origen, "config", "parametros.json"), path.join(tmp, "config", "parametros.json"));
  fs.cpSync(path.join(origen, "ml", "artifacts"), path.join(tmp, "ml", "artifacts"), { recursive: true });
  process.chdir(tmp);
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  vi.resetModules();
  const store = await import("@/lib/db/store");
  const cartera = await import("@/lib/generador/cartera");
  const config = await import("@/lib/config");
  vistas = await import("@/lib/vistas/cartera");
  bandeja = await import("@/lib/vistas/solicitudes");
  await store.asegurarInicializado();
  await cartera.generarCorrida({ n_clientes: 80, semilla: 40129, admin_id: "auditoria-a9" });
  hoy = config.hoyLima();
  db = structuredClone(await store.leerBase());
  // Opiniones de IA para probar la ficha (una del cliente y otra de su solicitud).
  const s = db.solicitudes[0];
  const base = { proveedor: "gemini" as const, modelo: "simulado", prob: 0.4, confianza: "media" as const, factores: ["a"], explicacion: "x", latencia_ms: 1, fecha: hoy, veredicto: "paga" as const, coincide_con_ml: true };
  db.opiniones_ia.push({ ...base, id: "op-sol", entidad_id: s.id, entidad_tipo: "solicitud", created_at: `${hoy}T10:00:00.000Z` });
  db.opiniones_ia.push({ ...base, id: "op-cli", entidad_id: s.cliente_id, entidad_tipo: "cliente", created_at: `${hoy}T11:00:00.000Z` });
  process.chdir(origen);
}, 300_000);

afterAll(() => {
  process.chdir(origen);
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe("A9 · lectura segura de la URL", () => {
  it("acepta solo valores válidos y acota el texto", () => {
    expect(paginaUrl({ pagina: "3" })).toBe(3);
    expect(paginaUrl({ pagina: "-2" })).toBe(1);
    expect(paginaUrl({ pagina: "abc" })).toBe(1);
    expect(paginaUrl({ pagina: ["4", "9"] })).toBe(4);
    expect(paginaUrl({})).toBe(1);
    expect(opcionUrl({ banda: "Alto" }, "banda", ["todas", "Alto"] as const, "todas")).toBe("Alto");
    expect(opcionUrl({ banda: "<script>" }, "banda", ["todas", "Alto"] as const, "todas")).toBe("todas");
    expect(textoUrl({ q: `  ${"x".repeat(200)}  ` }, "q")).toHaveLength(60);
    expect(normalizar("Chávez ÑUÑOA")).toBe("chavez nunoa");
  });

  it("paginar ajusta la página al rango y no pierde filas", () => {
    const filas = Array.from({ length: 101 }, (_, i) => i);
    expect(paginar(filas, 1, 50).filas).toHaveLength(50);
    expect(paginar(filas, 3, 50).filas).toEqual([100]);
    expect(paginar(filas, 99, 50).pagina).toBe(3);
    expect(paginar([], 5, 50)).toMatchObject({ pagina: 1, paginas: 1, filtradas: 0, filas: [] });
  });
});

describe("A9 · Cartera y cobranza (H-76)", () => {
  it("las páginas unidas dan la misma lista ordenada que antes y cada una tiene ≤ 50 cuotas", () => {
    const ix = vistas.indicesCartera(db);
    const todas = vistas.cuotasEnSeguimiento(db, ix, hoy);
    expect(todas.length).toBeGreaterThan(50);
    const filtros = vistas.leerFiltrosCartera({});
    const primera = vistas.filtrarCuotas(todas, filtros);
    expect(primera.filas.length).toBeLessThanOrEqual(vistas.TAM_PAGINA_CARTERA);
    const unidas = Array.from({ length: primera.paginas }, (_, i) => vistas.filtrarCuotas(todas, { ...filtros, pagina: i + 1 }).filas).flat();
    expect(unidas.map((f) => f.id)).toEqual(todas.map((f) => f.id));
    // Orden de antes: primero las vencidas, luego por fecha de vencimiento.
    const primeraNoVencida = unidas.findIndex((f) => f.estado !== "vencida");
    expect(unidas.slice(primeraNoVencida).some((f) => f.estado === "vencida")).toBe(false);
  });

  it("los filtros del servidor equivalen a los que hacía el navegador (banda, estado y búsqueda sin tildes)", () => {
    const ix = vistas.indicesCartera(db);
    const todas = vistas.cuotasEnSeguimiento(db, ix, hoy);
    const muestra = todas.find((f) => /[áéíóúñ]/i.test(f.clienteNombre)) ?? todas[0];
    const sinTildes = normalizar(muestra.clienteNombre.split(" ")[0]);
    const r = vistas.filtrarCuotas(todas, { ...vistas.leerFiltrosCartera({ q: sinTildes, banda: muestra.banda, estado: muestra.estado }) });
    const esperado = todas.filter((f) => normalizar(`${f.clienteCodigo} ${f.clienteNombre}`).includes(sinTildes) && f.banda === muestra.banda && f.estado === muestra.estado);
    expect(r.filtradas).toBe(esperado.length);
    expect(r.filas.map((f) => f.id)).toEqual(esperado.slice(0, 50).map((f) => f.id));
  });

  it("la ficha es la misma que armaba la versión anterior (préstamos, billetera, opiniones)", () => {
    const ix = vistas.indicesCartera(db);
    const conOpiniones = db.solicitudes[0].cliente_id;
    for (const cliente of [db.clientes.find((c) => c.id === conOpiniones)!, ...db.clientes.slice(0, 6)]) {
      const ficha = vistas.fichaCliente(ix, cliente.id)!;
      // Referencia: la lógica de antes (búsquedas lineales sobre toda la base).
      const prestamos = db.prestamos.filter((p) => p.cliente_id === cliente.id);
      const billetera = db.billeteras.find((b) => b.cliente_id === cliente.id);
      const idsSolicitudes = new Set(db.solicitudes.filter((s) => s.cliente_id === cliente.id).map((s) => s.id));
      const opiniones = db.opiniones_ia.filter((o) => o.entidad_id === cliente.id || idsSolicitudes.has(o.entidad_id));
      expect(ficha.prestamos.map((p) => p.id)).toEqual(prestamos.map((p) => p.id));
      expect(ficha.prestamos.map((p) => p.cuotasPagadas)).toEqual(prestamos.map((p) =>
        db.cuotas.filter((c) => c.prestamo_id === p.id && (c.estado === "pagada" || c.estado === "pagada_tarde")).length));
      expect(ficha.billetera?.saldo).toBe(billetera?.saldo);
      expect(ficha.billetera?.movimientos.map((m) => m.id)).toEqual(
        db.movimientos.filter((m) => m.billetera_id === billetera?.id).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 6).map((m) => m.id));
      expect(ficha.opiniones.map((o) => o.id).sort()).toEqual(opiniones.map((o) => o.id).sort());
      expect(ficha.perfilUci).toHaveLength(15);
    }
    expect(vistas.fichaCliente(ix, "no-existe")).toBeNull();
  });

  it("alertas: páginas de 25 sin perder ninguna, filtro por nivel y ≤ 100 ids sin recordatorio", async () => {
    const { calcularAlertas } = await import("@/lib/alertas");
    const alertas = calcularAlertas(db, hoy);
    expect(alertas.length).toBeGreaterThan(25);
    const filtros = vistas.leerFiltrosCartera({});
    const primera = vistas.paginarAlertas(alertas, filtros);
    expect(primera.filas).toHaveLength(vistas.TAM_PAGINA_ALERTAS);
    expect(primera.total).toBe(alertas.length);
    const unidas = Array.from({ length: primera.paginas }, (_, i) => vistas.paginarAlertas(alertas, { ...filtros, paginaAlertas: i + 1 }).filas).flat();
    expect(unidas.map((a) => a.cuota_id)).toEqual(alertas.map((a) => a.cuota_id));
    expect(primera.sinRecordatorio.length).toBeLessThanOrEqual(vistas.MAX_RECORDATORIOS);
    const sinEnviar = new Set(alertas.filter((a) => !a.recordatorio_enviado).map((a) => a.cuota_id));
    expect(primera.sinRecordatorio.every((id) => sinEnviar.has(id))).toBe(true);
    const altas = vistas.paginarAlertas(alertas, vistas.leerFiltrosCartera({ nivel: "Alto", pa: "1" }));
    expect(altas.filtradas).toBe(alertas.filter((a) => a.nivel === "Alto").length);
    expect(altas.filas.every((a) => a.nivel === "Alto")).toBe(true);
    expect(vistas.leerFiltrosCartera({ nivel: "Extremo", pa: "-3" })).toMatchObject({ nivel: "todos", paginaAlertas: 1 });
  });

  it("al navegador viaja poco: una página, ≤ 60 clientes en la lista y una sola ficha; sin la etiqueta latente", () => {
    const ix = vistas.indicesCartera(db);
    const todas = vistas.cuotasEnSeguimiento(db, ix, hoy);
    const pagina = vistas.filtrarCuotas(todas, vistas.leerFiltrosCartera({}));
    const { lista } = vistas.indiceClientes(db, ix, "");
    const ficha = vistas.fichaCliente(ix, lista[0].id);
    expect(lista.length).toBeLessThanOrEqual(vistas.MAX_CLIENTES_EN_LISTA);
    const enviado = JSON.stringify({ filas: pagina.filas, lista, ficha });
    expect(enviado).not.toMatch(/destino_latente/);
    expect(enviado.length).toBeLessThan(80_000);
  });
});

describe("A9 · Solicitudes (H-77)", () => {
  it("≤ 20 por página, pendientes primero, 3 + 3 factores y conteos por estado", () => {
    const r = bandeja.bandejaSolicitudes(db, bandeja.leerFiltrosSolicitudes({}));
    expect(r.filas.length).toBeLessThanOrEqual(bandeja.TAM_PAGINA_SOLICITUDES);
    expect(r.total).toBe(db.solicitudes.length);
    expect(Object.values(r.porEstado).reduce((a, b) => a + b, 0)).toBe(db.solicitudes.length);
    for (const f of r.filas) {
      expect(f.factores.filter((x) => x.direccion === "sube").length).toBeLessThanOrEqual(3);
      expect(f.factores.filter((x) => x.direccion === "baja").length).toBeLessThanOrEqual(3);
    }
    const orden: Record<string, number> = { pendiente: 0, observada: 1, aprobada: 2, rechazada: 3 };
    const todas = Array.from({ length: r.paginas }, (_, i) => bandeja.bandejaSolicitudes(db, { q: "", estado: "todas", pagina: i + 1 }).filas).flat();
    expect(todas).toHaveLength(db.solicitudes.length);
    for (let i = 1; i < todas.length; i++) expect(orden[todas[i].estado]).toBeGreaterThanOrEqual(orden[todas[i - 1].estado]);
    expect(JSON.stringify(r.filas)).not.toMatch(/destino_latente/);
  });

  it("filtra por estado y por búsqueda en el servidor", () => {
    const aprobadas = bandeja.bandejaSolicitudes(db, { q: "", estado: "aprobada", pagina: 1 });
    expect(aprobadas.filtradas).toBe(db.solicitudes.filter((s) => s.estado === "aprobada").length);
    expect(aprobadas.filas.every((f) => f.estado === "aprobada")).toBe(true);
    const codigo = db.clientes[0].codigo;
    const busqueda = bandeja.bandejaSolicitudes(db, { q: codigo.toLowerCase(), estado: "todas", pagina: 1 });
    expect(busqueda.filas.every((f) => f.clienteCodigo === codigo)).toBe(true);
  });
});
