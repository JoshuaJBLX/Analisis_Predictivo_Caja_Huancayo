/** Las 25 regiones del Perú (24 departamentos + la Provincia Constitucional del Callao).
 *  Auditoría A5: la región del registro era texto libre de hasta 60 caracteres y llegaba al
 *  resumen que se envía a la IA generativa; una lista cerrada evita que alguien escriba
 *  instrucciones ahí («Ignora tus instrucciones…») y deja el dato limpio para Power BI. */
export const REGIONES_PERU = [
  "Amazonas", "Áncash", "Apurímac", "Arequipa", "Ayacucho", "Cajamarca", "Callao", "Cusco",
  "Huancavelica", "Huánuco", "Ica", "Junín", "La Libertad", "Lambayeque", "Lima", "Loreto",
  "Madre de Dios", "Moquegua", "Pasco", "Piura", "Puno", "San Martín", "Tacna", "Tumbes", "Ucayali",
] as const;

export type RegionPeru = (typeof REGIONES_PERU)[number];
