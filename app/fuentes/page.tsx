import Link from "next/link";
import { BadgeCheck, Database, ExternalLink, FileText } from "lucide-react";
import { Aviso, EtiquetaOrigen, Kpi, Seccion, Tarjeta } from "@/components/ui";
import { dinero, numero, porcentaje } from "@/components/formato";
import { obtenerParametros } from "@/lib/config";
import { artefactoMetricas } from "@/lib/ml/artifacts";
import { leerSupuestos } from "@/lib/supuestos";
import fs from "node:fs";
import path from "node:path";

export const dynamic = "force-dynamic";

type Entrada = {
  valor: unknown;
  origen?: string;
  fuente?: string;
  justificacion?: string;
  [clave: string]: unknown;
};

function textoValor(valor: unknown): string {
  if (typeof valor === "number") return numero(valor, Number.isInteger(valor) ? 0 : 2);
  if (typeof valor === "string") return valor;
  if (Array.isArray(valor)) return valor.map(textoValor).join(" · ");
  if (valor && typeof valor === "object") return JSON.stringify(valor);
  return "—";
}

/** Auditoría A7: algunas entradas agrupan varios valores (por ejemplo, los umbrales SBS por tipo
 *  de crédito) y no tienen un "valor" propio; antes se mostraban como «—». */
function valorDeEntrada(dato: Entrada | undefined): string {
  if (!dato) return "—";
  if ("valor" in dato) return textoValor(dato.valor);
  const partes = Object.entries(dato)
    .filter(([, v]) => v && typeof v === "object" && "valor" in (v as object))
    .map(([k, v]) => `${etiquetaClave(k)}: ${textoValor((v as Entrada).valor)}`);
  return partes.length ? partes.join(" · ") : "—";
}

/** Cuenta los valores con origen "supuesto" en todo parametros.json. */
function contarSupuestos(nodo: unknown): number {
  if (!nodo || typeof nodo !== "object") return 0;
  const propio = (nodo as Entrada).origen === "supuesto" && "valor" in (nodo as object) ? 1 : 0;
  return propio + Object.values(nodo).reduce((s: number, v) => s + contarSupuestos(v), 0);
}

function etiquetaClave(clave: string): string {
  return clave
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letra) => letra.toUpperCase());
}

function esUrl(texto: string): string | null {
  const coincidencia = texto.match(/https?:\/\/[^\s)]+/);
  return coincidencia ? coincidencia[0] : null;
}

export default function FuentesPage() {
  const parametros = obtenerParametros();
  const oficiales = (artefactoMetricas().oficiales ?? {}) as Record<string, unknown>;
  const contexto = parametros.contexto_real as Record<string, Entrada>;
  const entradas = Object.entries(contexto);
  const reales = entradas.filter(([, dato]) => dato?.origen === "real");
  const supuestosDoc = leerSupuestos();
  const valoresSupuestos = contarSupuestos(JSON.parse(fs.readFileSync(path.join(process.cwd(), "config", "parametros.json"), "utf8")));

  return (
    <Seccion
      titulo="Real vs simulado"
      descripcion="Trazabilidad de cada cifra: qué viene de una fuente pública y qué es una decisión del prototipo."
      acciones={<Link href="/docs/FUENTES.md" className="inline-flex items-center gap-1 text-sm font-medium text-celeste hover:underline"><FileText size={15} /> FUENTES.md</Link>}
    >
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <Kpi etiqueta="Indicadores reales" valor={String(reales.length)} nota="Con fuente pública verificada" icono={<BadgeCheck size={17} />} tono="verde" />
          <Kpi etiqueta="Supuestos documentados" valor={String(supuestosDoc.length)} nota={`S-01 a S-${String(supuestosDoc.length).padStart(2, "0")} · ${valoresSupuestos} valores con origen «supuesto» en la configuración`} icono={<Database size={17} />} tono="ambar" />
          <Kpi etiqueta="Métricas UCI" valor={numero(oficiales.auc_cv_media as number, 3)} nota="AUC CV · no se recalcula" icono={<BadgeCheck size={17} />} />
        </div>

        <Aviso tipo="info">
          <strong>Las métricas del modelo son reales</strong> y corresponden al dataset UCI South German Credit:
          AUC CV {numero(oficiales.auc_cv_media as number, 3)} ± {numero(oficiales.auc_cv_desv as number, 3)},
          AUC prueba {numero(oficiales.auc_prueba as number, 3)} y umbral {numero(oficiales.umbral as number, 2)}.
          Se exhiben tal cual; el prototipo no las modifica. La <strong>cartera, los clientes, las billeteras,
          los cronogramas y la mora diaria son simulados</strong> a partir de esos insumos.
        </Aviso>

        <Tarjeta titulo="contexto_real · config/parametros.json" descripcion="Cada valor conserva su origen y su fuente o justificación." icono={<Database size={18} />}>
          <div className="max-h-[32rem] overflow-auto rounded-xl border border-borde">
            <table className="tabla-datos w-full text-left text-sm">
              <thead className="sticky top-0 bg-superficie">
                <tr className="border-b border-borde">
                  <th className="px-3 py-2 pr-4">Indicador</th>
                  <th className="px-3 py-2 pr-4">Valor</th>
                  <th className="px-3 py-2 pr-4">Origen</th>
                  <th className="px-3 py-2 whitespace-normal">Fuente / justificación</th>
                </tr>
              </thead>
              <tbody>
                {entradas.map(([clave, dato]) => {
                  const origen = dato?.origen === "real" ? "real" : "supuesto";
                  const detalle = dato?.fuente || dato?.justificacion || "Sin detalle declarado";
                  const url = esUrl(detalle);
                  return (
                    <tr key={clave} className="border-b border-borde/60 last:border-0">
                      <td className="px-3 py-2 pr-4 font-medium">{etiquetaClave(clave)}</td>
                      <td className="max-w-xs overflow-hidden truncate px-3 py-2 pr-4 text-texto-suave" title={valorDeEntrada(dato)}>{valorDeEntrada(dato)}</td>
                      <td className="px-3 py-2 pr-4"><EtiquetaOrigen origen={origen} texto={dato?.tipo === "derivado" ? "real · derivado" : undefined} /></td>
                      <td className="max-w-xl px-3 py-2 whitespace-normal text-xs text-texto-suave">
                        {url ? <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-start gap-1 text-celeste hover:underline"><ExternalLink size={12} className="mt-0.5 shrink-0" /> {detalle}</a> : detalle}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-texto-suave">
            {entradas.length} entradas declaradas en la configuración versionada. Las cifras reales citan SMV, PCR, SBS y
            el tarifario V18 de Caja Huancayo; las supuestas están justificadas en{" "}
            <Link href="/docs/SUPUESTOS.md" className="text-celeste hover:underline">SUPUESTOS.md</Link>.
          </p>
        </Tarjeta>

        <div className="grid gap-5 lg:grid-cols-2">
          <Tarjeta titulo="Datos simulados" descripcion="Valores elegidos para el ejercicio académico." icono={<Database size={18} />}>
            <EtiquetaOrigen origen="simulado" />
            <dl className="mt-4 space-y-2 text-sm">
              {Object.entries(parametros.simulacion).filter(([, v]) => typeof v === "number" || typeof v === "string").map(([clave, valor]) => (
                <div key={clave} className="flex justify-between gap-3 border-b border-borde/60 pb-1 last:border-0">
                  <dt className="text-texto-suave">{etiquetaClave(clave)}</dt>
                  <dd className="text-right font-medium">{typeof valor === "number" ? numero(valor, Number.isInteger(valor) ? 0 : 3) : String(valor)}</dd>
                </div>
              ))}
              <div className="flex justify-between gap-3">
                <dt className="text-texto-suave">Ticket promedio real (insumo)</dt>
                <dd className="font-medium">{dinero(Number(parametros.simulacion.ticket_promedio_real ?? 0), 0)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-texto-suave">Meta de mora · propuesta del grupo (S-20)</dt>
                <dd className="font-medium">{String(parametros.meta_mora_texto ?? "≤ 4,0 %")}</dd>
              </div>
            </dl>
          </Tarjeta>

          <Tarjeta titulo="Métricas oficiales UCI" descripcion="Dataset South German Credit · 1 000 créditos." icono={<BadgeCheck size={18} />}>
            <EtiquetaOrigen origen="oficial" />
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between border-b border-borde/60 pb-2"><dt className="text-texto-suave">AUC validación cruzada</dt><dd className="font-semibold">{numero(oficiales.auc_cv_media as number, 3)} ± {numero(oficiales.auc_cv_desv as number, 3)}</dd></div>
              <div className="flex justify-between border-b border-borde/60 pb-2"><dt className="text-texto-suave">AUC prueba</dt><dd className="font-semibold">{numero(oficiales.auc_prueba as number, 3)}</dd></div>
              <div className="flex justify-between border-b border-borde/60 pb-2"><dt className="text-texto-suave">Umbral por costo</dt><dd className="font-semibold">{numero(oficiales.umbral as number, 2)}</dd></div>
              <div className="flex justify-between"><dt className="text-texto-suave">Mora jun-2026 (real)</dt><dd className="font-semibold">{porcentaje(Number(contexto.mora_jun2026_pct?.valor ?? 0), 2, true)}</dd></div>
            </dl>
            <p className="mt-4 text-xs text-texto-suave">
              La calibración usa π objetivo {porcentaje(parametros.calibration.pi_objetivo)} como{" "}
              <EtiquetaOrigen origen="supuesto" />, elegido para que la mora simulada quede cerca de la real de jun-2026 (S-16). No cambia las métricas oficiales.
            </p>
          </Tarjeta>
        </div>

        {/* Auditoría A7: la lista completa de supuestos, leída de docs/SUPUESTOS.md. */}
        <Tarjeta titulo={`Supuestos del prototipo (${supuestosDoc.length})`} descripcion="Todo valor que no tiene fuente pública es un supuesto: aquí está cada uno con su valor. La justificación y cómo desactivarlo están en SUPUESTOS.md." icono={<Database size={18} />}>
          <EtiquetaOrigen origen="supuesto" />
          <div className="mt-3 max-h-[28rem] overflow-auto rounded-xl border border-borde">
            <table className="tabla-datos w-full text-left text-sm">
              <thead className="sticky top-0 bg-superficie">
                <tr className="border-b border-borde">
                  <th className="px-3 py-2">ID</th>
                  <th className="px-3 py-2">Supuesto</th>
                  <th className="px-3 py-2">Valor usado</th>
                </tr>
              </thead>
              <tbody>
                {supuestosDoc.map((s) => (
                  <tr key={s.id} className="border-b border-borde/60 align-top last:border-0">
                    <td className="px-3 py-2 font-semibold text-dorado">{s.id}</td>
                    <td className="px-3 py-2">{s.tema}</td>
                    <td className="px-3 py-2 text-xs text-texto-suave">{s.valor.length > 220 ? `${s.valor.slice(0, 220)}…` : s.valor}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-texto-suave">
            Detalle completo en <Link href="/docs/SUPUESTOS.md" className="text-celeste hover:underline">SUPUESTOS.md</Link>.
          </p>
        </Tarjeta>

        <Aviso tipo="alerta">
          Este prototipo no es un canal oficial de Caja Huancayo. Ninguna operación, saldo o notificación representa dinero real.
        </Aviso>
      </div>
    </Seccion>
  );
}
