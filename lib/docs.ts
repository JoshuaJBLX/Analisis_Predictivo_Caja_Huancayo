/** Inventario único de los documentos que el visor de /docs puede mostrar.
 *  La lista es una whitelist: nunca se construye una ruta de archivo a partir
 *  de texto libre procedente de la URL (evita path traversal). */
export const DOCUMENTOS = [
  { archivo: "FUENTES.md", titulo: "Fuentes verificadas", detalle: "Cifras reales, organismos y enlaces verificados." },
  { archivo: "SUPUESTOS.md", titulo: "Supuestos", detalle: "Parámetros supuestos y su justificación (S-01 en adelante)." },
  { archivo: "MODELOS.md", titulo: "Modelos y artefactos ML", detalle: "Modelo oficial UCI, comparación de algoritmos y calibración." },
  { archivo: "ARQUITECTURA.md", titulo: "Arquitectura", detalle: "Componentes, flujo de datos, seguridad y modos de almacenamiento." },
  { archivo: "KPIS.md", titulo: "Diccionario de KPIs", detalle: "Fórmula, unidad, línea base, meta y origen de cada indicador." },
  { archivo: "POWERBI.md", titulo: "Exportación Power BI", detalle: "Modelo estrella, CSV generados y pasos para importarlos." },
  { archivo: "GUIA_DOCENTE.md", titulo: "Guía docente", detalle: "Recorrido de demostración por los tres roles y verificación." },
  { archivo: "RLS_PRUEBAS.md", titulo: "Pruebas de RLS", detalle: "Pruebas de acceso por rol en Supabase." },
  { archivo: "DESPLEGAMIENTO.md", titulo: "Despliegue", detalle: "Pasos manuales para GitHub, Supabase y Vercel." },
] as const;

export type ArchivoDocumento = (typeof DOCUMENTOS)[number]["archivo"];

export function documentoPorArchivo(archivo: string) {
  return DOCUMENTOS.find((d) => d.archivo === archivo) ?? null;
}
