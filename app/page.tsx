import Link from "next/link";
import { ArrowRight, BarChart3, BadgeCheck, Database, ShieldCheck, Sparkles } from "lucide-react";
import { GraficoMora } from "@/components/grafico-mora";
import { Aviso, EtiquetaOrigen, Tarjeta, CLASE_BOTON, CLASE_BOTON_SECUNDARIO } from "@/components/ui";
import { dinero, numero, porcentaje } from "@/components/formato";
import { contextoReal, obtenerParametros } from "@/lib/config";
import { artefactoMetricas } from "@/lib/ml/artifacts";
import { obtenerSesion } from "@/lib/auth";

export const dynamic = "force-dynamic";

type Indicador = { valor: number | number[]; anios?: string[]; origen?: string; fuente?: string };

function indicador(clave: string): Indicador | null {
  const dato = contextoReal(clave) as Indicador | null;
  return dato && typeof dato === "object" ? dato : null;
}

function ultimo(dato: Indicador | null): number {
  if (!dato) return 0;
  return Array.isArray(dato.valor) ? Number(dato.valor.at(-1) ?? 0) : Number(dato.valor ?? 0);
}

function fuenteCorta(dato: Indicador | null): string {
  if (!dato?.fuente) return "fuente no declarada";
  return dato.fuente.split(",")[0].replace(/\s*\(PDF.*$/i, "").trim();
}

function numeroOficial(valor: unknown, decimales: number): number {
  const n = Number(valor);
  return Number.isFinite(n) ? Number(n.toFixed(decimales)) : 0;
}

export default async function InicioPage() {
  const sesion = await obtenerSesion();
  const parametros = obtenerParametros();
  const oficiales = (artefactoMetricas().oficiales ?? {}) as Record<string, unknown>;
  const bandas = (oficiales.bandas ?? {}) as Record<string, { creditos: number; tasa_real_mal_pago: number; prob_media: number }>;
  const segmentos = (oficiales.kmeans as { creditos_por_segmento?: Record<string, number> } | undefined)?.creditos_por_segmento ?? {};

  const colocaciones = indicador("colocaciones_anuales_soles_mm");
  const deudores = indicador("deudores_anuales");
  const moraDiciembre = indicador("mora_diciembre_anual_pct");
  const moraJunio = indicador("mora_jun2026_pct");
  const ticket = indicador("ticket_promedio_soles");

  const puntosMora = (moraDiciembre?.anios ?? []).map((anio, i) => ({
    etiqueta: anio,
    mora: numeroOficial(Array.isArray(moraDiciembre?.valor) ? moraDiciembre.valor[i] : 0, 2),
  }));

  const cifras = [
    { etiqueta: "Colocaciones 2025", valor: `${numero(ultimo(colocaciones))} MM`, detalle: "S/ millones", dato: colocaciones },
    { etiqueta: "Deudores 2025", valor: numero(ultimo(deudores)), detalle: "personas naturales y jurídicas", dato: deudores },
    { etiqueta: "Mora dic-2025", valor: porcentaje(ultimo(moraDiciembre), 2, true), detalle: "ratio anual al 31 de diciembre", dato: moraDiciembre },
    { etiqueta: "Mora jun-2026", valor: porcentaje(ultimo(moraJunio), 2, true), detalle: "informe no auditado", dato: moraJunio },
    { etiqueta: "Ticket promedio", valor: dinero(ultimo(ticket), 0), detalle: "derivado de colocaciones / deudores", dato: ticket },
  ];

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-3xl border border-borde bg-gradient-to-br from-fondo via-celeste/20 to-fondo px-6 py-10 text-texto sm:px-10">
        <div className="max-w-3xl">
          <span className="inline-flex items-center gap-2 rounded-full bg-celeste/15 px-3 py-1 text-xs font-semibold ring-1 ring-inset ring-celeste/40">
            <ShieldCheck size={14} aria-hidden /> Evaluación de riesgo crediticio · demo académica
          </span>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">RiesgoScore Huancayo</h1>
          <p className="mt-3 text-base leading-relaxed text-texto-suave sm:text-lg">
            Simulamos una cartera crediticia, calculamos probabilidades de riesgo con el modelo oficial de la
            UCI South German Credit y mostramos cómo una alerta temprana puede cambiar el comportamiento de pago.
            Las cifras institucionales se muestran con su fuente; los clientes y movimientos son ficticios.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href={sesion ? "/cliente" : "/login"} className="inline-flex items-center gap-2 rounded-lg bg-celeste px-5 py-2.5 text-sm font-semibold text-fondo hover:bg-celeste/85">
              {sesion ? "Ir a mi portal" : "Ingresar"} <ArrowRight size={15} aria-hidden />
            </Link>
            <Link href="/registro" className={CLASE_BOTON_SECUNDARIO + " border-celeste/40 bg-celeste/10 text-texto hover:bg-celeste/25"}>
              Crear cuenta
            </Link>
          </div>
        </div>
        <div className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full bg-celeste/5" />
      </section>

      <Aviso tipo="alerta">
        <strong>Datos simulados.</strong> Los clientes, préstamos, cuotas, movimientos y opiniones de IA son generados
        para el prototipo. Solo las cifras rotuladas como “fuente real” provienen de fuentes públicas citadas en{" "}
        <Link href="/fuentes" className="underline">Real vs simulado</Link> y en{" "}
        <Link href="/docs/FUENTES.md" className="underline">FUENTES.md</Link>. Ningún número oficial de AUC se recalcula.
      </Aviso>

      <section aria-labelledby="cifras-reales">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="cifras-reales" className="text-xl font-semibold text-texto">Contexto real · Caja Huancayo</h2>
            <p className="mt-1 text-sm text-texto-suave">Indicadores públicos, con la fuente asociada en cada tarjeta.</p>
          </div>
          <EtiquetaOrigen origen="real" texto="fuente real · SMV / PCR / SBS" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {cifras.map((c) => (
            <Tarjeta key={c.etiqueta} className="flex h-full flex-col justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-texto-suave">{c.etiqueta}</p>
                <p className="mt-2 text-xl font-semibold text-texto">{c.valor}</p>
                <p className="mt-1 text-xs text-texto-suave">{c.detalle}</p>
              </div>
              <div className="mt-4 border-t border-borde/60 pt-3">
                <EtiquetaOrigen origen="real" />
                <p className="mt-1 text-[11px] leading-snug text-texto-suave">{fuenteCorta(c.dato)}</p>
              </div>
            </Tarjeta>
          ))}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <Tarjeta titulo="Serie real de mora" descripcion="Ratio de mora al cierre de cada año · 2021–2025." icono={<BarChart3 size={18} />} className="lg:col-span-2">
          <EtiquetaOrigen origen="real" texto="fuente real · SMV Memoria Anual 2025" />
          <div className="mt-3">
            <GraficoMora puntos={puntosMora} altura={220} />
          </div>
          <p className="mt-2 text-xs text-texto-suave">
            Meta propuesta {String(parametros.meta_mora_texto ?? "≤ 4,0 %")}: <EtiquetaOrigen origen="supuesto" /> No es una meta oficial de la Caja.
          </p>
        </Tarjeta>

        <Tarjeta titulo="Modelo oficial" descripcion="Métricas UCI · South German Credit · no se modifican." icono={<BadgeCheck size={18} />}>
          <EtiquetaOrigen origen="oficial" />
          <dl className="mt-4 space-y-3">
            <div className="flex items-baseline justify-between border-b border-borde/60 pb-2">
              <dt className="text-sm text-texto-suave">AUC validación cruzada</dt>
              <dd className="text-lg font-semibold text-celeste">
                {numero(numeroOficial(oficiales.auc_cv_media, 3), 3)} ± {numero(numeroOficial(oficiales.auc_cv_desv, 3), 3)}
              </dd>
            </div>
            <div className="flex items-baseline justify-between border-b border-borde/60 pb-2">
              <dt className="text-sm text-texto-suave">AUC prueba</dt>
              <dd className="text-lg font-semibold text-celeste">{numero(numeroOficial(oficiales.auc_prueba, 3), 3)}</dd>
            </div>
            <div className="flex items-baseline justify-between">
              <dt className="text-sm text-texto-suave">Umbral por costo</dt>
              <dd className="text-lg font-semibold text-celeste">{numero(numeroOficial(oficiales.umbral, 2), 2)}</dd>
            </div>
          </dl>
          <p className="mt-4 text-xs text-texto-suave">Regresión logística · 1 000 créditos · 700 entrenamiento / 300 prueba.</p>
        </Tarjeta>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Tarjeta titulo="Bandas oficiales" descripcion="Distribución y tasa real de mal pago por banda en el dataset UCI." icono={<Database size={18} />}>
          <div className="overflow-x-auto">
            <table className="tabla-datos w-full text-left text-sm">
              <thead className="text-texto-suave">
                <tr className="border-b border-borde"><th className="py-2 pr-4">Banda</th><th className="py-2 pr-4">Créditos</th><th className="py-2 pr-4">Prob. media</th><th className="py-2">Mal pago real</th></tr>
              </thead>
              <tbody>
                {(["Bajo", "Medio", "Alto"] as const).map((banda) => (
                  <tr key={banda} className="border-b border-borde/60">
                    <td className="py-2 pr-4 font-medium">{banda}</td>
                    <td className="py-2 pr-4">{numero(bandas[banda]?.creditos ?? 0)}</td>
                    <td className="py-2 pr-4">{porcentaje(bandas[banda]?.prob_media ?? 0)}</td>
                    <td className="py-2 font-semibold text-texto">{porcentaje(bandas[banda]?.tasa_real_mal_pago ?? 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3"><EtiquetaOrigen origen="oficial" /></p>
        </Tarjeta>

        <Tarjeta titulo="Segmentos oficiales" descripcion="Agrupamientos K-means del cuaderno original: plazo, monto y edad." icono={<Sparkles size={18} />}>
          <div className="space-y-3">
            {Object.entries(segmentos).map(([nombre, cantidad]) => (
              <div key={nombre} className="flex items-center justify-between gap-4 border-b border-borde/60 pb-2 text-sm last:border-0 last:pb-0">
                <span className="text-texto">{nombre}</span>
                <span className="font-semibold text-texto">{numero(cantidad)} créditos</span>
              </div>
            ))}
          </div>
          <p className="mt-4"><EtiquetaOrigen origen="oficial" /></p>
        </Tarjeta>
      </div>

      <Tarjeta titulo="¿Cómo se usa el prototipo?" descripcion="Tres pasos, todos con datos ficticios.">
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            { n: "1", t: "Crea tu cuenta", d: "Regístrate como cliente y completa tus 15 atributos UCI desde listas desplegables." },
            { n: "2", t: "Solicita un crédito", d: "Elige producto, monto, plazo y frecuencia; visualiza la probabilidad y sus factores." },
            { n: "3", t: "Analiza y cobra", d: "El analista decide con bandas y puede pedir una segunda opinión de IA opcional." },
          ].map((paso) => (
            <div key={paso.n} className="rounded-xl bg-fondo/50 p-4">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-celeste/20 text-sm font-bold text-celeste">{paso.n}</span>
              <p className="mt-3 font-semibold text-texto">{paso.t}</p>
              <p className="mt-1 text-sm text-texto-suave">{paso.d}</p>
            </div>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href="/login" className={CLASE_BOTON}>Ingresar <ArrowRight size={15} aria-hidden /></Link>
          <Link href="/registro" className={CLASE_BOTON_SECUNDARIO}>Crear cuenta</Link>
        </div>
      </Tarjeta>
    </div>
  );
}
