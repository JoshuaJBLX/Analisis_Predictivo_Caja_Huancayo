import fs from "node:fs";
import path from "node:path";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FileText } from "lucide-react";
import { VisorMarkdown } from "@/components/docs/visor-markdown";
import { Aviso, Seccion, Tarjeta } from "@/components/ui";
import { documentoPorArchivo } from "@/lib/docs";

export const dynamic = "force-dynamic";

/** Los documentos se leen del repositorio en el servidor. El nombre de archivo
 *  viene de una whitelist (lib/docs.ts), nunca directamente de la URL. */
export default async function DocumentoPage({ params }: { params: Promise<{ archivo: string }> }) {
  const { archivo } = await params;
  const documento = documentoPorArchivo(archivo);
  if (!documento) notFound();

  const ruta = path.join(process.cwd(), "docs", documento.archivo);
  if (!fs.existsSync(ruta)) notFound();
  const contenido = fs.readFileSync(ruta, "utf8");
  const modificado = fs.statSync(ruta).mtime.toLocaleDateString("es-PE", { timeZone: "America/Lima" });

  return (
    <Seccion
      titulo={documento.titulo}
      descripcion={`${documento.archivo} · contenido del repositorio · última modificación ${modificado}`}
      acciones={
        <Link href="/docs" className="inline-flex items-center gap-1 text-sm font-medium text-celeste hover:underline">
          <ArrowLeft size={15} aria-hidden /> Volver a documentación
        </Link>
      }
    >
      <Tarjeta icono={<FileText size={18} />}>
        <Aviso tipo="alerta">
          Prototipo académico · Universidad Continental · No es un canal oficial de Caja Huancayo.
          Las cifras reales se citan con su fuente; el resto está rotulado como supuesto o simulado.
        </Aviso>
        <div className="mt-6">
          <VisorMarkdown contenido={contenido} />
        </div>
      </Tarjeta>
    </Seccion>
  );
}
