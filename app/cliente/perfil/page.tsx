import Link from "next/link";
import { UserRound } from "lucide-react";
import { contextoCliente } from "@/components/servidor/contexto-cliente";
import { FormularioPerfil } from "@/components/cliente/formulario-perfil";
import { Aviso, EtiquetaOrigen, Seccion, Tarjeta } from "@/components/ui";
import { FEATURES_PREGUNTADAS, perfilCompleto } from "@/lib/perfil53";

export const dynamic = "force-dynamic";

export default async function PerfilPage() {
  const { cliente } = await contextoCliente();
  const registro = (cliente ?? {}) as unknown as Record<string, unknown>;
  const valores = Object.fromEntries(FEATURES_PREGUNTADAS.map((f) => [f, String(registro[f] ?? "")]));

  return (
    <Seccion
      titulo="Mi perfil"
      descripcion="Tus respuestas alimentan el modelo oficial de riesgo (plan, sección 5.3)."
      acciones={<EtiquetaOrigen origen="oficial" texto="UCI · South German Credit" />}
    >
      <div className="space-y-5">
        {!cliente && (
          <Aviso tipo="alerta">
            Esta cuenta no tiene cliente asociado. Puedes crear uno desde{" "}
            <Link href="/registro" className="underline">Crear cuenta</Link>.
          </Aviso>
        )}
        {cliente && !perfilCompleto(cliente) && (
          <Aviso tipo="alerta">Completa tu perfil para poder solicitar un crédito.</Aviso>
        )}
        <Tarjeta titulo="Preguntas del perfil" descripcion="Cada respuesta corresponde a una categoría del modelo entrenado con datos UCI." icono={<UserRound size={18} />}>
          <FormularioPerfil
            valores={valores}
            ingreso={cliente?.ingreso_mensual_soles ?? 0}
            egreso={cliente?.egreso_mensual_soles ?? 0}
          />
        </Tarjeta>
      </div>
    </Seccion>
  );
}
