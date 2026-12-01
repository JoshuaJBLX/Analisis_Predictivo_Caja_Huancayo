import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, BarChart3, BellRing, CheckCircle2, ClipboardList, ShieldAlert, Target, TrendingUp } from "lucide-react";
import { calcularKpisPanel, moraMensual, type FilaKpi } from "@/lib/kpis-panel";
import { GraficoMora } from "@/components/grafico-mora";
import { PanelIA } from "@/components/analista/panel-ia";
import { Aviso, EtiquetaOrigen, Kpi, Seccion, Tarjeta, Vacio } from "@/components/ui";
import { dinero, fechaCorta, numero, porcentaje } from "@/components/formato";
import { obtenerSesion } from "@/lib/auth";
import { obtenerParametros } from "@/lib/config";
import { leerBase } from "@/lib/db/store";

export const dynamic = "force-dynamic";

export default async function AnalistaPage() {
  const sesion = await obtenerSesion();
  if (!sesion || (sesion.rol !== "analista" && sesion.rol !== "admin")) redirect("/login");
  const db = await leerBase();
  const parametros = obtenerParametros();
  const ultimo = db.kpi_diario.at(-1);
  // Plan 6 (Analista): evolución desde ene-2025 (cierre de cada mes).
  const serie = moraMensual(db);
  const pendientes = db.solicitudes.filter((s) => s.estado === "pendiente").length;
  const kpis = calcularKpisPanel(db);
  const pagosATiempo = kpis.find((k) => k.nombre === "Pagos a tiempo")?.valor ?? null;
  const formato = (k: FilaKpi) => k.valor === null ? "—" : k.unidad === "%" ? porcentaje(k.valor, 1, true) : numero(k.valor);

  return (
    <Seccion
      titulo="Panel de mora y decisiones"
      descripcion={`Última fecha simulada: ${fechaCorta(ultimo?.fecha)} · ${sesion.nombre}`}
      acciones={<EtiquetaOrigen origen="simulado" texto="KPIs simulados · no son reporte oficial" />}
    >
      <div className="space-y-5">
        {!ultimo && (
          <Aviso tipo="alerta">
            Aún no hay KPIs diarios. Un administrador debe generar una corrida y ejecutar “Poner al día” desde{" "}
            <Link href="/admin" className="underline">Admin</Link>.
          </Aviso>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Kpi etiqueta="Mora simulada" valor={porcentaje(ultimo?.mora_simulada ?? 0, 2, true)} nota={`Meta propuesta ${String(parametros.meta_mora_texto ?? "≤ 4,0 %")} · supuesta`} icono={<TrendingUp size={17} />} tono="rojo" />
          <Kpi etiqueta="Cuotas exigibles" valor={numero(ultimo?.cuotas_exigibles ?? 0)} nota="Cronograma simulado" icono={<ClipboardList size={17} />} />
          <Kpi etiqueta="Cuotas vencidas" valor={numero(ultimo?.cuotas_vencidas ?? 0)} nota="Pendientes de cobro" icono={<AlertTriangle size={17} />} tono="rojo" />
          <Kpi etiqueta="Pagos a tiempo" valor={pagosATiempo === null ? "—" : porcentaje(pagosATiempo, 1, true)} nota={`${numero(ultimo?.cuotas_pagadas_tiempo ?? 0)} cuotas pagadas hasta su vencimiento`} icono={<CheckCircle2 size={17} />} tono="verde" />
          <Kpi etiqueta="Cuotas en riesgo" valor={numero(ultimo?.cuotas_en_riesgo ?? 0)} nota="Vencidas + las que vencen en ≤ 7 días" icono={<ShieldAlert size={17} />} tono="ambar" />
          <Kpi etiqueta="Recordatorios" valor={numero(ultimo?.recordatorios ?? 0)} nota={`${pendientes} solicitudes por decidir`} icono={<BellRing size={17} />} tono="violeta" />
        </div>

        <Tarjeta titulo="Indicadores del plan (sección 4.3)" descripcion="Valor actual, fórmula, línea base y meta de cada KPI. Las metas «propuesta del grupo» no son metas oficiales de la Caja." icono={<Target size={18} />}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-texto-suave">
                <tr className="border-b border-borde">
                  <th className="py-2 pr-3">KPI</th><th className="py-2 pr-3">Valor</th><th className="py-2 pr-3">Fórmula</th>
                  <th className="py-2 pr-3">Línea base</th><th className="py-2 pr-3">Meta</th><th className="py-2">Origen</th>
                </tr>
              </thead>
              <tbody>
                {kpis.map((k) => (
                  <tr key={k.nombre} className="border-b border-borde/50 align-top">
                    <td className="py-2 pr-3 font-medium text-texto">{k.nombre}</td>
                    <td className={`py-2 pr-3 font-semibold ${k.cumple === true ? "text-verde" : k.cumple === false ? "text-coral-claro" : "text-texto"}`}>
                      {formato(k)}{k.cumple === true ? " ✓" : k.cumple === false ? " ✗" : ""}
                    </td>
                    <td className="py-2 pr-3 text-texto-suave">{k.formula}</td>
                    <td className="py-2 pr-3 text-texto-suave">{k.base}</td>
                    <td className="py-2 pr-3 text-texto-suave">{k.meta}</td>
                    <td className="py-2"><EtiquetaOrigen origen={k.origenValor} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-texto-suave">✓ cumple la meta · ✗ no la cumple · sin marca: indicador de monitoreo. Detalle en docs/KPIS.md.</p>
        </Tarjeta>

        <div className="grid gap-5 lg:grid-cols-3">
          <Tarjeta titulo="Evolución mensual de la mora simulada" descripcion="Cierre de cada mes desde ene-2025. Ratio = saldo de préstamos con alguna cuota con más de 30 días de atraso / saldo total vigente (simulado, S-19)." icono={<BarChart3 size={18} />} className="lg:col-span-2">
            <EtiquetaOrigen origen="simulado" />
            <div className="mt-4">
              {serie.length ? <GraficoMora puntos={serie} altura={240} color="#FF4D5E" meta={Number(parametros.meta_mora)} /> : <Vacio mensaje="Genera una corrida simulada para ver la serie histórica." />}
            </div>
            <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-texto-suave">
              Línea punteada: meta propuesta {String(parametros.meta_mora_texto ?? "≤ 4,0 %")}
              <EtiquetaOrigen origen="supuesto" />
            </p>
          </Tarjeta>

          <Tarjeta titulo="Saldos simulados" descripcion={`Corte ${fechaCorta(ultimo?.fecha)}`}>
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between border-b border-borde/60 pb-2"><dt className="text-texto-suave">Vigente</dt><dd className="font-semibold text-verde">{dinero(ultimo?.saldo_vigente ?? 0)}</dd></div>
              <div className="flex justify-between border-b border-borde/60 pb-2"><dt className="text-texto-suave">Atrasado</dt><dd className="font-semibold text-coral-claro">{dinero(ultimo?.saldo_atrasado ?? 0)}</dd></div>
              <div className="flex justify-between"><dt className="text-texto-suave">Pagos tras recordatorio</dt><dd className="font-semibold">{numero(ultimo?.pagos_tras_recordatorio ?? 0)}</dd></div>
            </dl>
            <p className="mt-4"><EtiquetaOrigen origen="simulado" /></p>
          </Tarjeta>
        </div>

        <PanelIA />
      </div>
    </Seccion>
  );
}
