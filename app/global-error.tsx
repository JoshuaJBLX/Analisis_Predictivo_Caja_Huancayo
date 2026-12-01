"use client";

/** Auditoría A9 (H-81): error en el diseño raíz. Next.js no aplica aquí los estilos globales,
 *  por eso los colores del estilo C2 van en línea. */
export default function ErrorGlobal({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="es">
      <body style={{ margin: 0, minHeight: "100vh", background: "#0A1424", color: "#F2F7FD", fontFamily: "system-ui, 'Segoe UI', Roboto, sans-serif", display: "grid", placeItems: "center" }}>
        <title>Error · RiesgoScore Huancayo</title>
        <main role="alert" style={{ maxWidth: 520, padding: 24, border: "1px solid #224166", borderRadius: 16, background: "#152943" }}>
          <h1 style={{ fontSize: 24, margin: 0 }}>El prototipo tuvo un problema</h1>
          <p style={{ color: "#A9BFD6", lineHeight: 1.6 }}>
            No se pudo mostrar la aplicación. Espera unos segundos y vuelve a intentarlo. Si se repite, avisa al administrador.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            style={{ background: "#5AA9FF", color: "#0A1424", border: 0, borderRadius: 8, padding: "10px 16px", fontWeight: 600, fontSize: 16, cursor: "pointer" }}
          >
            Reintentar
          </button>
        </main>
      </body>
    </html>
  );
}
