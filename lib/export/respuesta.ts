/** Auditoría A10 (H-89): Vercel corta las respuestas normales de más de 4,5 MB, pero no las
 *  enviadas por partes («streamed responses»). El ZIP de Power BI pesa ≈ 6 KB por cliente:
 *  1,84 MB con 300 clientes, y pasaría el límite cerca de los 730. Enviarlo por partes de
 *  256 KB evita ese tope sin cambiar el archivo. */
const TROZO = 256 * 1024;

export function respuestaDescarga(datos: Uint8Array, nombre: string, tipo = "application/zip"): Response {
  let posicion = 0;
  const cuerpo = new ReadableStream<Uint8Array>({
    pull(control) {
      if (posicion >= datos.length) {
        control.close();
        return;
      }
      control.enqueue(datos.subarray(posicion, posicion + TROZO));
      posicion += TROZO;
    },
  });
  const seguro = nombre.replace(/[^\w.\-]/g, "_");
  return new Response(cuerpo, {
    headers: {
      "Content-Type": tipo,
      "Content-Disposition": `attachment; filename="${seguro}"`,
      "Cache-Control": "no-store",
    },
  });
}
