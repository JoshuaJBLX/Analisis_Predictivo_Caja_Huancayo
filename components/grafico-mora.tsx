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

export function GraficoMora({
  puntos,
  altura = 210,
  meta,
  color = "#2563eb",
}: {
  puntos: PuntoMora[];
  altura?: number;
  meta?: number;
  color?: string;
}) {
  if (puntos.length === 0) {
    return <p className="py-8 text-center text-sm text-texto-suave">No hay observaciones para graficar.</p>;
  }
  return (
    <div className="w-full" style={{ height: altura }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={puntos} margin={{ top: 8, right: 12, bottom: 4, left: -16 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis dataKey="etiqueta" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} domain={["auto", "auto"]} />
          <Tooltip
            formatter={(valor) => [`${Number(valor).toFixed(2).replace(".", ",")} %`, "Mora"]}
            contentStyle={{ borderRadius: 10, border: "1px solid #e2e8f0", fontSize: 12 }}
          />
          {meta !== undefined && <ReferenceLine y={meta} stroke="#f59e0b" strokeDasharray="4 4" />}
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
