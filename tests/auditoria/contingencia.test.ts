/** Auditoría A10 (plan A10.4) · Plan de contingencia para la sustentación: guarda una copia
 *  reciente del ZIP de Power BI exportado desde el Supabase REAL (solo lectura; no escribe en la
 *  bitácora) en la carpeta `contingencia/` (ignorada por Git) y mide su tamaño, porque Vercel no
 *  deja descargar respuestas de más de 4,5 MB.
 *    $env:RS_PRUEBA_SUPABASE = "1"; npx vitest run tests/auditoria/contingencia.test.ts */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

const activa = process.env.RS_PRUEBA_SUPABASE === "1";
const LIMITE_VERCEL_BYTES = 4.5 * 1024 * 1024;

function cargarEnv(archivo: string): void {
  const ruta = path.join(process.cwd(), archivo);
  if (!fs.existsSync(ruta)) return;
  for (const linea of fs.readFileSync(ruta, "utf8").split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(linea.trim());
    if (m && m[2]) process.env[m[1]] = m[2];
  }
}

describe.skipIf(!activa)("A10 · copia de contingencia del ZIP de Power BI", () => {
  it("exporta, guarda en contingencia/ y cabe en el límite de respuesta de Vercel", async () => {
    cargarEnv(".env.local");
    delete process.env.VERCEL;
    vi.resetModules();
    const store = await import("@/lib/db/store");
    const { exportarEstrella } = await import("@/lib/export/estrella");
    expect(store.modoSupabase).toBe(true);
    const db = await store.leerBase();
    const resultado = await exportarEstrella(db);
    const carpeta = path.join(process.cwd(), "contingencia");
    fs.mkdirSync(carpeta, { recursive: true });
    const destino = path.join(carpeta, resultado.nombre);
    fs.writeFileSync(destino, resultado.buffer);
    const mb = (resultado.buffer.length / 1024 / 1024).toFixed(2);
    const porCliente = resultado.buffer.length / Math.max(1, db.clientes.length);
    const clientesHastaLimite = Math.floor(LIMITE_VERCEL_BYTES / porCliente);
    process.stdout.write(`\n[A10] ${destino}\n[A10] ${mb} MB con ${db.clientes.length} clientes (≈ ${Math.round(porCliente / 1024)} KB por cliente; el límite de 4,5 MB alcanza para ≈ ${clientesHastaLimite} clientes)\n`);
    expect(resultado.buffer.length).toBeLessThan(LIMITE_VERCEL_BYTES);
  }, 300_000);
});
