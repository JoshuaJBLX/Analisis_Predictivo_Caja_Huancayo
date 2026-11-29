import Link from "next/link";
import { CreditCard } from "lucide-react";
import { contextoCliente } from "@/components/servidor/contexto-cliente";
import { FormularioSolicitud } from "@/components/cliente/formulario-solicitud";
import { Aviso, Seccion } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function SolicitarPage() {
  const { db, cliente } = await contextoCliente();
  const productos = db.productos
    .filter((p) => p.activo)
    .map((p) => ({
      id: p.id,
      nombre: p.nombre,
      codigo: p.codigo,
      monto_min_soles: p.monto_min_soles,
      monto_max_soles: p.monto_max_soles,
      plazo_min_meses: p.plazo_min_meses,
      plazo_max_meses: p.plazo_max_meses,
      frecuencias_permitidas: p.frecuencias_permitidas,
      tea_min: p.tea_min,
      tea_max: p.tea_max,
      origen: p.origen,
      fuente: p.fuente,
    }));

  return (
    <Seccion titulo="Solicitar crédito" descripcion="Elige un producto simulado y observa la evaluación del modelo oficial." acciones={<CreditCard size={22} className="text-celeste" />}>
      <div className="space-y-5">
        {!cliente && (
          <Aviso tipo="alerta">
            Tu cuenta demo no tiene cliente asociado. Crea una cuenta desde{" "}
            <Link href="/registro" className="underline">Crear cuenta</Link> para enviar solicitudes.
          </Aviso>
        )}
        <FormularioSolicitud productos={productos} />
      </div>
    </Seccion>
  );
}
