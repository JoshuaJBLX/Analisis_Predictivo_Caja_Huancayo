"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export interface PuntoMora {
  etiqueta: string;
  mora: number;
}

/** Auditoría A9 (H-79, H-80, H-85): colores del estilo C2 (plan maestro §6) en vez de los grises
 *  y el ámbar por defecto, ejes de 12 px con contraste suficiente sobre el fondo oscuro, tooltip
 *  oscuro y una descripción en texto para lectores de pantalla.
 *  Los atributos SVG no aceptan var(--…), por eso los colores van en hexadecimal. */
const C2 = {
  celeste: "#5AA9FF",
  dorado: "#F2C14E",
  texto: "#F2F7FD",
  textoSuave: "#A9BFD6",
  borde: "#224166",
  superficie: "#152943",
};

function porcentajeTexto(valor: number): string {
  return `${valor.toFixed(2).replace(".", ",")} %`;
}

export function GraficoMora({
  puntos,
  altura = 210,
  meta,
  color = C2.celeste,
}: {
  puntos: PuntoMora[];
  altura?: number;
  meta?: number;
  color?: string;
}) {
  if (puntos.length === 0) {
    return <p className="py-8 text-center text-sm text-texto-suave">No hay observaciones para graficar.</p>;
  }
  const primero = puntos[0];
  const ultimo = puntos[puntos.length - 1];
  const descripcion = `Gráfico de líneas de la mora: ${puntos.length} puntos, de ${primero.etiqueta} (${porcentajeTexto(primero.mora)}) a ${ultimo.etiqueta} (${porcentajeTexto(ultimo.mora)})${meta !== undefined ? `; meta ${porcentajeTexto(meta)}` : ""}.`;
  return (
    <div className="w-full" style={{ height: altura }} role="img" aria-label={descripcion}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={puntos} margin={{ top: 8, right: 12, bottom: 4, left: -16 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={C2.borde} />
          <XAxis dataKey="etiqueta" tick={{ fontSize: 12, fill: C2.textoSuave }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fontSize: 12, fill: C2.textoSuave }} axisLine={false} tickLine={false} domain={["auto", "auto"]} />
          <Tooltip
            formatter={(valor) => [porcentajeTexto(Number(valor)), "Mora"]}
            contentStyle={{ borderRadius: 10, border: `1px solid ${C2.borde}`, backgroundColor: C2.superficie, color: C2.texto, fontSize: 13 }}
            labelStyle={{ color: C2.texto }}
            itemStyle={{ color: C2.texto }}
            cursor={{ stroke: C2.textoSuave, strokeDasharray: "3 3" }}
          />
          {meta !== undefined && <ReferenceLine y={meta} stroke={C2.dorado} strokeDasharray="4 4" />}
          <Line
            type="monotone"
            dataKey="mora"
            stroke={color}
            strokeWidth={2}
            dot={{ r: 3, fill: color }}
            activeDot={{ r: 5 }}
            name="Mora"
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
