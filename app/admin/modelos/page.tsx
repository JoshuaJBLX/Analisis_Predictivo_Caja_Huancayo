import { redirect } from "next/navigation";
import { Layers3 } from "lucide-react";
import { AccionesModelo, type ModeloVista } from "@/components/admin/acciones-modelo";
import { Aviso, EtiquetaOrigen, Seccion, Tarjeta } from "@/components/ui";
import { numero, porcentaje } from "@/components/formato";
import { obtenerSesion } from "@/lib/auth";
import { obtenerParametros } from "@/lib/config";
import { leerBase } from "@/lib/db/store";
import { artefactoMetricas, resumenOficial } from "@/lib/ml/artifacts";

export const dynamic = "force-dynamic";

function n(valor: unknown, decimales = 3): string {
  return typeof valor === "number" ? numero(valor, decimales) : "—";
}

export default async function ModelosPage() {
  const sesion = await obtenerSesion();
  if (!sesion || sesion.rol !== "admin") redirect("/login");
  const db = await leerBase();
  const parametros = obtenerParametros();
  const artefacto = artefactoMetricas();
  const oficiales = (artefacto.oficiales ?? {}) as Record<string, unknown>;
  const crudo = artefacto.comparacion_algoritmos;
  const comparacion: Record<string, unknown>[] = Array.isArray(crudo)
    ? (crudo as Record<string, unknown>[])
    : [];
  const modelos: ModeloVista[] = db.modelos.map((m) => ({
    id: m.id,
    tipo: m.tipo,
    fecha: m.fecha,
    activo: m.activo,
    metricas: m.metricas as Record<string, unknown>,
  }));

  return (
    <Seccion
      titulo="Modelos y métricas"
      descripcion="Comparación oficial de algoritmos y gestión de versiones reentrenadas."
      acciones={<EtiquetaOrigen origen="oficial" texto="UCI · South German Credit" />}
    >
      <div className="space-y-5">
        <Aviso tipo="info">
          Estas métricas son <strong>reales</strong> y provienen del artefacto versionado del C2. El reentrenamiento usa la
          cartera simulada, se guarda como versión aparte y jamás sobrescribe los números oficiales. La calibración usa pi{" "}
          {porcentaje(parametros.calibration.pi_objetivo, 1)} (<EtiquetaOrigen origen="supuesto" />).
        </Aviso>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-celeste/40 bg-celeste/10 p-4">
            <p className="text-xs uppercase tracking-wide text-texto-suave">AUC validación cruzada</p>
            <p className="mt-1 text-2xl font-semibold text-celeste">{n(oficiales.auc_cv_media)} ± {n(oficiales.auc_cv_desv)}</p>
          </div>
          <div className="rounded-xl border border-verde/40 bg-verde/10 p-4">
            <p className="text-xs uppercase tracking-wide text-texto-suave">AUC prueba</p>
            <p className="mt-1 text-2xl font-semibold text-verde">{n(oficiales.auc_prueba)}</p>
          </div>
          <div className="rounded-xl border border-dorado/40 bg-dorado/10 p-4">
            <p className="text-xs uppercase tracking-wide text-texto-suave">Umbral por costo</p>
            <p className="mt-1 text-2xl font-semibold text-dorado">{n(oficiales.umbral)}</p>
          </div>
        </div>

        <Tarjeta titulo="Comparación de algoritmos" descripcion="Resultados oficiales con la misma partición estratificada." icono={<Layers3 size={18} />}>
          {comparacion.length === 0 ? (
            <p className="p-6 text-center text-sm text-texto-suave">No hay comparación disponible en el artefacto.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="tabla-datos w-full text-left text-sm">
                <thead className="text-texto-suave">
                  <tr className="border-b border-borde">
                    <th className="py-2 pr-4">Algoritmo</th>
                    <th className="py-2 pr-4">AUC CV</th>
                    <th className="py-2 pr-4">Desv.</th>
                    <th className="py-2 pr-4">AUC prueba</th>
                    <th className="py-2 pr-4">Umbral</th>
                    <th className="py-2 pr-4">Recall</th>
                    <th className="py-2">Costo</th>
                  </tr>
                </thead>
                <tbody>
                  {comparacion.map((f, indice) => (
                    <tr key={String(f.modelo ?? indice)} className={`border-b border-borde/60 last:border-0 ${indice === 0 ? "bg-celeste/10" : ""}`}>
                      <td className="py-2 pr-4 font-medium">
                        {String(f.modelo ?? "—")}
                        {indice === 0 && <span className="ml-2 text-xs font-normal text-celeste">seleccionado</span>}
                      </td>
                      <td className="py-2 pr-4 font-semibold text-celeste">{n(f.auc_cv_media)}</td>
                      <td className="py-2 pr-4">{n(f.auc_cv_desv)}</td>
                      <td className="py-2 pr-4">{n(f.auc_prueba)}</td>
                      <td className="py-2 pr-4">{n(f.umbral)}</td>
                      <td className="py-2 pr-4">{n(f.recall)}</td>
                      <td className="py-2">{typeof f.costo === "number" ? numero(f.costo) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Tarjeta>

        <Tarjeta titulo="Versiones" descripcion="Reentrena, activa o conserva la versión oficial." icono={<Layers3 size={18} />}>
          <AccionesModelo modelos={modelos} semillaInicial={Number(parametros.simulacion.semilla ?? 40129)} oficial={resumenOficial()} />
        </Tarjeta>
      </div>
    </Seccion>
  );
}
