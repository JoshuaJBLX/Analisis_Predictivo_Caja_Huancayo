import { redirect } from "next/navigation";
import { Download, FileSpreadsheet, ShieldCheck } from "lucide-react";
import { BotonExportar } from "@/components/admin/boton-exportar";
import { Aviso, EtiquetaOrigen, Seccion, Tarjeta } from "@/components/ui";
import { numero } from "@/components/formato";
import { obtenerSesion } from "@/lib/auth";
import { leerBase } from "@/lib/db/store";

export const dynamic = "force-dynamic";

const HECHOS = [
  "fact_cuotas.csv",
  "fact_prestamos.csv",
  "fact_movimientos.csv",
  "fact_solicitudes.csv",
  "fact_kpi_diario.csv",
];

const DIMENSIONES = [
  "dim_fecha.csv",
  "dim_cliente.csv",
  "dim_producto.csv",
  "dim_frecuencia.csv",
  "dim_banda.csv",
  "dim_segmento.csv",
  "dim_estado_cuota.csv",
  "dim_region.csv",
];

export default async function ExportarPage() {
  const sesion = await obtenerSesion();
  if (!sesion || sesion.rol !== "admin") redirect("/login");
  const db = await leerBase();
  const total = db.clientes.length + db.prestamos.length + db.cuotas.length + db.movimientos.length + db.solicitudes.length + db.kpi_diario.length;

  return (
    <Seccion
      titulo="Exportar para Power BI"
      descripcion="Paquete ZIP con esquema estrella, UTF-8 y separador coma."
      acciones={<EtiquetaOrigen origen="simulado" />}
    >
      <div className="space-y-5">
        <Aviso tipo="riesgo">
          El ZIP contiene clientes y movimientos <strong>simulados</strong>. No contiene información real de Caja
          Huancayo y su uso es estrictamente académico. Tampoco se incluye la etiqueta latente del generador.
        </Aviso>

        <div className="grid gap-5 lg:grid-cols-3">
          <Tarjeta titulo="Descarga" descripcion={`${numero(total)} filas base disponibles para el modelo estrella.`} icono={<Download size={18} />}>
            <BotonExportar />
          </Tarjeta>

          <Tarjeta titulo="Tablas de hechos" descripcion="Grano declarado para cada hecho." icono={<FileSpreadsheet size={18} />}>
            <ul className="space-y-1 text-sm">
              {HECHOS.map((archivo) => (
                <li key={archivo} className="rounded-lg bg-fondo/50 px-3 py-1.5 font-mono text-xs text-texto">{archivo}</li>
              ))}
            </ul>
          </Tarjeta>

          <Tarjeta titulo="Dimensiones" descripcion="Relaciones 1:* desde la dimensión al hecho." icono={<ShieldCheck size={18} />}>
            <ul className="grid grid-cols-1 gap-1 text-sm sm:grid-cols-2">
              {DIMENSIONES.map((archivo) => (
                <li key={archivo} className="rounded-lg bg-fondo/50 px-3 py-1.5 font-mono text-xs text-texto">{archivo}</li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-texto-suave">
              También se incluye <code className="rounded bg-superficie px-1">LEEME.txt</code> con el diccionario y la
              definición simplificada de mora simulada.
            </p>
          </Tarjeta>
        </div>
      </div>
    </Seccion>
  );
}
