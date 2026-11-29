import Link from "next/link";
import { UserRound } from "lucide-react";
import { contextoCliente } from "@/components/servidor/contexto-cliente";
import { FormularioPerfil } from "@/components/cliente/formulario-perfil";
import { Aviso, EtiquetaOrigen, Seccion, Tarjeta } from "@/components/ui";
import { artefactoLogistica } from "@/lib/ml/artifacts";

export const dynamic = "force-dynamic";

export default async function PerfilPage() {
  const { cliente } = await contextoCliente();
  const artefacto = artefactoLogistica();
  const features = artefacto.features_categoricas;
  const categorias = artefacto.categorias_por_feature;
  const registro = (cliente ?? {}) as unknown as Record<string, unknown>;
  const valores = Object.fromEntries(features.map((f) => [f, String(registro[f] ?? "")]));

  return (
    <Seccion
      titulo="Mi perfil UCI"
      descripcion="Quince atributos categóricos que alimentan el modelo oficial de riesgo."
      acciones={<EtiquetaOrigen origen="oficial" texto="UCI · South German Credit" />}
    >
      <div className="space-y-5">
        {!cliente && (
          <Aviso tipo="alerta">
            Esta cuenta demo no tiene cliente simulado. Puedes crear uno desde{" "}
            <Link href="/registro" className="underline">Crear cuenta</Link>.
          </Aviso>
        )}
        <Tarjeta titulo="Atributos del solicitante" descripcion="Generado desde artefactoLogistica().features_categoricas y categorias_por_feature." icono={<UserRound size={18} />}>
          <FormularioPerfil features={features} categorias={categorias} valores={valores} />
        </Tarjeta>
        <Aviso>
          Las etiquetas son categorías históricas del dataset alemán (DM, años, etc.) y no productos de Caja Huancayo.
          Se conservan para no alterar el modelo oficial; solo se usan dentro del prototipo.
        </Aviso>
      </div>
    </Seccion>
  );
}
