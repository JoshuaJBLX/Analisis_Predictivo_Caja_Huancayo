import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Activity,
  Bot,
  Database as DatabaseIcon,
  FileClock,
  LockKeyhole,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { FiltroBitacora } from "@/components/admin/filtro-bitacora";
import { PonerAlDia } from "@/components/admin/poner-al-dia";
import { PruebaIA } from "@/components/admin/prueba-ia";
import { Aviso, EtiquetaOrigen, Kpi, Seccion, Tarjeta, Vacio } from "@/components/ui";
import { fechaHora, numero, porcentaje } from "@/components/formato";
import { obtenerSesion } from "@/lib/auth";
import { leerBase } from "@/lib/db/store";
import { usoDiario } from "@/lib/limites";
import { usoLLMHoy } from "@/lib/llm/cupo";
import { modeloGemini, modelosOpenRouter } from "@/lib/llm/proveedores";
import { coincidenciaPorSolicitud } from "@/lib/kpis-panel";
import type { ParametrosUrl } from "@/lib/paginacion";
import { bitacoraFiltrada, tamanoAproximadoMb } from "@/lib/vistas/admin";


export const dynamic = "force-dynamic";

export default async function AdminPage({ searchParams }: { searchParams: Promise<ParametrosUrl> }) {
  const sesion = await obtenerSesion();
  if (!sesion || sesion.rol !== "admin") redirect("/login");
  const db = await leerBase();
  const estado = db.estado_sistema[0];
  const ultimoKpi = db.kpi_diario.at(-1);
  const conteos = (Object.entries(db) as [string, unknown[]][])
    .map(([tabla, filas]) => ({ tabla, total: Array.isArray(filas) ? filas.length : 0 }))
    .sort((a, b) => a.tabla.localeCompare(b.tabla));
  // Auditoría A12 (H-37): bitácora con filtro por acción y tamaño aproximado de la base (plan §6).
  const bitacora = bitacoraFiltrada(db, await searchParams);
  const tamanoMb = tamanoAproximadoMb(db);
  // Auditoría A8: misma definición que el panel del analista y la exportación (una por solicitud).
  const coincidencias = [...coincidenciaPorSolicitud(db).values()];
  const opinionesValidas = coincidencias;
  const acuerdoIA = coincidencias.length ? coincidencias.filter(Boolean).length / coincidencias.length : null;

  const proveedores = [
    process.env.OPENROUTER_API_KEY ? "OpenRouter" : null,
    process.env.GEMINI_API_KEY ? "Google Gemini" : null,
  ].filter((nombre): nombre is string => Boolean(nombre));
  const modoDoble = process.env.LLM_MODO_DOBLE === "true";
  // Auditoría A6 (H-10): cupo usado hoy por proveedor, consultas de la demo y opiniones guardadas.
  const usoLLM = usoLLMHoy(db);
  const consultasIA = usoDiario(db, "consulta_ia");
  const cupo = {
    modelos: { openrouter: modelosOpenRouter().join(" → "), gemini: modeloGemini() },
    proveedores: (["openrouter", "gemini"] as const).map((p) => ({
      nombre: p === "openrouter" ? "OpenRouter" : "Google Gemini",
      configurado: p === "openrouter" ? Boolean(process.env.OPENROUTER_API_KEY) : Boolean(process.env.GEMINI_API_KEY),
      usadas: usoLLM[p].usadas, limite: usoLLM[p].limite,
    })),
    consultasHoy: consultasIA.usados, consultasLimite: consultasIA.limite,
    opinionesGuardadas: new Set(db.opiniones_ia.filter((o) => !o.error && o.veredicto !== "na").map((o) => o.entidad_id)).size,
  };

  return (
    <Seccion
      titulo="Estado del sistema"
      descripcion={`Vista de operación · ${sesion.nombre} · datos reales y simulados rotulados`}
      acciones={<EtiquetaOrigen origen="simulado" />}
    >
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Kpi etiqueta="Clientes simulados" valor={numero(db.clientes.length)} nota={`${numero(db.cuotas.length)} cuotas`} icono={<DatabaseIcon size={17} />} />
          <Kpi etiqueta="Mora simulada" valor={porcentaje(ultimoKpi?.mora_simulada ?? 0, 2, true)} nota="KPI generado, no oficial" icono={<TrendingUp size={17} />} tono="rojo" />
          <Kpi etiqueta="Corridas" valor={numero(db.corridas_generador.length)} nota="Generación de cartera" icono={<Activity size={17} />} tono="violeta" />
          <Kpi
            etiqueta="Acuerdo IA ↔ ML"
            valor={acuerdoIA === null ? "—" : porcentaje(acuerdoIA, 1)}
            nota={`${numero(opinionesValidas.length)} solicitudes con opinión válida · igual que coincide_llm del ZIP`}
            icono={<Bot size={17} />}
            tono="azul"
          />
          <Kpi etiqueta="Bitácora" valor={numero(db.bitacora.length)} nota="Eventos registrados" icono={<FileClock size={17} />} tono="ambar" />
        </div>

        <div className="grid gap-5 lg:grid-cols-3">
          <Tarjeta titulo="Puesta al día" descripcion="Avanza la simulación hasta la fecha actual de Lima." icono={<Activity size={18} />}>
            <PonerAlDia ultimaFecha={estado?.ultima_fecha_procesada} />
            <dl className="mt-4 space-y-2 border-t border-borde pt-3 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="flex items-center gap-1 text-texto-suave"><LockKeyhole size={14} /> Bloqueo</dt>
                <dd className={estado?.lock ? "font-semibold text-dorado" : "font-semibold text-verde"}>
                  {estado?.lock ? "activo" : "libre"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-texto-suave">Versión activa</dt>
                <dd className="text-right font-medium">{estado?.version_modelo_activo ?? "—"}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-texto-suave">Tamaño aproximado de la base</dt>
                <dd className="text-right font-medium">≈ {numero(tamanoMb, 0)} de 500 MB</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-texto-suave">Modelos registrados</dt>
                <dd className="font-medium">{numero(db.modelos.length)}</dd>
              </div>
            </dl>
          </Tarjeta>

          <Tarjeta titulo="IA generativa" descripcion="Proveedor opcional, modo doble y prueba de conexión." icono={<Bot size={18} />} className="lg:col-span-2">
            <PruebaIA proveedores={proveedores} modoDoble={modoDoble} cupo={cupo} />
            {proveedores.length === 0 && (
              <div className="mt-4">
                <Aviso tipo="alerta">
                  <strong>Degradación activa:</strong> no hay proveedor de IA configurado. El panel de KPIs, el modelo
                  estadístico UCI y todas las operaciones simuladas siguen disponibles; las funciones generativas
                  muestran solo información agregada.
                </Aviso>
              </div>
            )}
          </Tarjeta>
        </div>

        <Tarjeta titulo="Conteo por tabla" descripcion="Filas actuales en la base simulada (o en Supabase si está configurado)." icono={<DatabaseIcon size={18} />}>
          <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {conteos.map(({ tabla, total }) => (
              <div key={tabla} className="flex items-center justify-between gap-2 rounded-lg bg-fondo/50 px-3 py-2">
                <span className="truncate text-xs text-texto-suave" title={tabla}>{tabla}</span>
                <span className="font-semibold text-texto">{numero(total)}</span>
              </div>
            ))}
          </div>
          <p className="mt-3">
            <Link href="/fuentes" className="inline-flex items-center gap-1 text-sm text-celeste hover:underline">
              <Sparkles size={14} /> Ver qué datos son reales y cuáles simulados
            </Link>
          </p>
        </Tarjeta>

        <Tarjeta
          titulo="Bitácora"
          descripcion={`Últimos ${numero(bitacora.filas.length)} de ${numero(bitacora.total)} eventos${bitacora.accion ? ` de «${bitacora.accion.replaceAll("_", " ")}»` : ""}: generación, decisiones, recordatorios, IA y exportación.`}
          icono={<FileClock size={18} />}
          acciones={<Link href="/admin/modelos" className="text-sm text-celeste hover:underline">Ver modelos</Link>}
        >
          <div className="mb-3"><FiltroBitacora acciones={bitacora.acciones} accion={bitacora.accion} /></div>
          {bitacora.filas.length === 0 ? (
            <Vacio mensaje="Todavía no hay eventos. Genera una cartera o ejecuta la puesta al día para registrar actividad." />
          ) : (
            <div className="overflow-x-auto">
              <table className="tabla-datos w-full text-left text-sm">
                <thead className="text-texto-suave">
                  <tr className="border-b border-borde">
                    <th className="py-2 pr-4">Fecha</th>
                    <th className="py-2 pr-4">Acción</th>
                    <th className="py-2 pr-4">Entidad</th>
                    <th className="py-2">Detalle</th>
                  </tr>
                </thead>
                <tbody>
                  {bitacora.filas.map((b) => (
                    <tr key={b.id} className="border-b border-borde/60 last:border-0">
                      <td className="py-2 pr-4 text-xs text-texto-suave">{fechaHora(b.created_at)}</td>
                      <td className="py-2 pr-4 font-medium">{b.accion.replaceAll("_", " ")}</td>
                      <td className="py-2 pr-4 text-xs text-texto-suave">{b.entidad.slice(0, 16)}</td>
                      <td className="max-w-xl truncate py-2 text-xs text-texto-suave" title={b.detalle}>{b.detalle}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Tarjeta>
      </div>
    </Seccion>
  );
}
