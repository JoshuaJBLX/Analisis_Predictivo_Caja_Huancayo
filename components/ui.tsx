import type { ReactNode } from "react";
import { AlertTriangle, Info } from "lucide-react";

type Origen = "real" | "oficial" | "supuesto" | "simulado";

const ESTILOS_ORIGEN: Record<Origen, string> = {
  real: "bg-verde/15 text-verde ring-verde/40",
  oficial: "bg-celeste/15 text-celeste ring-celeste/40",
  supuesto: "bg-dorado/15 text-dorado ring-dorado/40",
  simulado: "bg-coral/15 text-coral-claro ring-coral/40",
};

const TEXTO_ORIGEN: Record<Origen, string> = {
  real: "fuente real",
  oficial: "UCI · South German Credit",
  supuesto: "supuesto",
  simulado: "dato simulado",
};

export function EtiquetaOrigen({ origen, texto }: { origen: Origen; texto?: string }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${ESTILOS_ORIGEN[origen]}`}>
      {texto ?? TEXTO_ORIGEN[origen]}
    </span>
  );
}

export function Tarjeta({
  titulo,
  descripcion,
  icono,
  acciones,
  children,
  className = "",
}: {
  titulo?: string;
  descripcion?: string;
  icono?: ReactNode;
  acciones?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`tarjeta-sombra min-w-0 rounded-2xl border border-borde bg-superficie p-5 ${className}`}>
      {(titulo || acciones) && (
        <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            {icono && <span className="mt-0.5 text-celeste">{icono}</span>}
            <div>
              {titulo && <h2 className="text-lg font-semibold text-texto">{titulo}</h2>}
              {descripcion && <p className="mt-1 max-w-2xl text-sm text-texto-suave">{descripcion}</p>}
            </div>
          </div>
          {acciones}
        </header>
      )}
      {children}
    </section>
  );
}

export function Seccion({
  titulo,
  descripcion,
  acciones,
  children,
}: {
  titulo: string;
  descripcion?: string;
  acciones?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mb-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-texto sm:text-4xl">{titulo}</h1>
          {descripcion && <p className="mt-1 text-base text-texto-suave">{descripcion}</p>}
        </div>
        {acciones}
      </div>
      {children}
    </div>
  );
}

const ESTADOS: Record<string, string> = {
  pendiente: "bg-dorado/15 text-dorado ring-dorado/40",
  vencida: "bg-riesgo/25 text-coral-claro ring-coral/40",
  pagada: "bg-verde/15 text-verde ring-verde/40",
  pagada_tarde: "bg-celeste/15 text-celeste ring-celeste/40",
  parcial: "bg-celeste/15 text-celeste ring-celeste/40",
  aprobada: "bg-verde/15 text-verde ring-verde/40",
  observada: "bg-dorado/15 text-dorado ring-dorado/40",
  rechazada: "bg-riesgo/25 text-coral-claro ring-coral/40",
  vigente: "bg-celeste/15 text-celeste ring-celeste/40",
  cancelado: "bg-borde/60 text-texto-suave ring-borde",
  en_mora: "bg-riesgo/25 text-coral-claro ring-coral/40",
  castigado: "bg-borde text-texto-suave ring-borde",
  completada: "bg-verde/15 text-verde ring-verde/40",
  error: "bg-riesgo/25 text-coral-claro ring-coral/40",
  Bajo: "bg-verde/15 text-verde ring-verde/40",
  Medio: "bg-dorado/15 text-dorado ring-dorado/40",
  Alto: "bg-riesgo/25 text-coral-claro ring-coral/40",
};

export function PildoraEstado({ estado }: { estado: string }) {
  const texto: Record<string, string> = { pagada_tarde: "pagada tardía", en_mora: "en mora" };
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${ESTADOS[estado] ?? "bg-borde/60 text-texto-suave ring-borde"}`}>
      {texto[estado] ?? estado.replaceAll("_", " ")}
    </span>
  );
}

export function Aviso({
  tipo = "info",
  children,
}: {
  tipo?: "info" | "alerta" | "riesgo";
  children: ReactNode;
}) {
  const Icono = tipo === "info" ? Info : AlertTriangle;
  const estilo = tipo === "alerta"
    ? "border-dorado/40 bg-dorado/10 text-dorado"
    : tipo === "riesgo"
      ? "border-riesgo/50 bg-riesgo/15 text-coral-claro"
      : "border-celeste/40 bg-celeste/10 text-texto";
  return (
    <div className={`flex gap-2 rounded-xl border px-3 py-2 text-sm ${estilo}`}>
      <Icono size={16} className="mt-0.5 shrink-0" aria-hidden />
      <div>{children}</div>
    </div>
  );
}

export function Vacio({
  titulo = "Sin datos todavía",
  mensaje,
}: {
  titulo?: string;
  mensaje: string;
}) {
  return (
    <div className="rounded-xl border border-dashed border-borde bg-fondo/50 px-4 py-8 text-center">
      <p className="font-medium text-texto">{titulo}</p>
      <p className="mx-auto mt-1 max-w-xl text-sm text-texto-suave">{mensaje}</p>
    </div>
  );
}

export function Campo({
  etiqueta,
  ayuda,
  children,
}: {
  etiqueta: string;
  ayuda?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-texto">{etiqueta}</span>
      {children}
      {ayuda && <span className="mt-1 block text-xs text-texto-suave">{ayuda}</span>}
    </label>
  );
}

export const CLASE_INPUT =
  "w-full rounded-lg border border-borde bg-fondo px-3 py-2 text-base text-texto outline-none transition placeholder:text-texto-suave/60 focus:border-celeste focus:ring-2 focus:ring-celeste/30";

export const CLASE_BOTON =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-celeste px-4 py-2 text-sm font-semibold text-fondo transition hover:bg-celeste/85 disabled:cursor-not-allowed disabled:opacity-50";

export const CLASE_BOTON_SECUNDARIO =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-borde bg-superficie px-3 py-2 text-sm font-medium text-texto transition hover:border-celeste/60 hover:bg-borde/50 disabled:cursor-not-allowed disabled:opacity-50";

const TONOS_KPI: Record<string, string> = {
  azul: "text-celeste",
  verde: "text-verde",
  ambar: "text-dorado",
  rojo: "text-coral-claro",
  violeta: "text-celeste",
};

export function Kpi({
  etiqueta,
  valor,
  nota,
  icono,
  tono = "azul",
}: {
  etiqueta: string;
  valor: string;
  nota?: string;
  icono?: ReactNode;
  tono?: keyof typeof TONOS_KPI;
}) {
  return (
    <div className="tarjeta-sombra rounded-xl border border-borde bg-superficie p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-texto-suave">{etiqueta}</p>
        {icono && <span className={TONOS_KPI[tono]}>{icono}</span>}
      </div>
      <p className={`mt-2 text-2xl font-semibold tracking-tight sm:text-3xl ${TONOS_KPI[tono]}`}>{valor}</p>
      {nota && <p className="mt-1 text-xs text-texto-suave">{nota}</p>}
    </div>
  );
}

export function Mensaje({
  texto,
  tipo = "error",
}: {
  texto: string | null;
  tipo?: "error" | "exito";
}) {
  if (!texto) return null;
  return (
    <p
      role="status"
      className={`rounded-lg px-3 py-2 text-sm ${tipo === "error" ? "bg-riesgo/20 text-coral-claro" : "bg-verde/15 text-verde"}`}
    >
      {texto}
    </p>
  );
}
