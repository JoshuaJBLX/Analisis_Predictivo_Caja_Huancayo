import Link from "next/link";
import { FileText } from "lucide-react";
import { Seccion, Tarjeta } from "@/components/ui";
import { DOCUMENTOS } from "@/lib/docs";

export const dynamic = "force-dynamic";

export default function DocsPage() {
  return (
    <Seccion
      titulo="Documentación del prototipo"
      descripcion="Documentos versionados del repositorio. Se muestran tal cual; no son canales oficiales de Caja Huancayo."
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {DOCUMENTOS.map((d) => (
          <Link key={d.archivo} href={`/docs/${d.archivo}`} className="group">
            <Tarjeta titulo={d.titulo} descripcion={d.detalle} icono={<FileText size={18} />} className="h-full transition group-hover:border-celeste/60">
              <p className="text-sm font-medium text-celeste">Abrir {d.archivo} →</p>
            </Tarjeta>
          </Link>
        ))}
      </div>
    </Seccion>
  );
}
